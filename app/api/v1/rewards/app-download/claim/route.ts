import { after } from "next/server";
import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk, readJson } from "@/lib/api/response";
import { verifyAppCheckRequest } from "@/lib/app-check";
import {
  getAppDownloadRewardEligibility,
  getAppDownloadRewardPlan,
  newAppDownloadRewardTransactionId,
  reserveAppDownloadRewardClaim,
} from "@/lib/db/app-download-reward";
import { finishTransaction } from "@/lib/db/transactions";
import { groupPhone, PHONE_PATTERN } from "@/lib/phone";
import { planAlternates, recordAttempt, switchProvider, type Route } from "@/lib/db/failover";
import { pickDataProvider } from "@/lib/db/data-purchase";
import { notify } from "@/lib/notify";
import { callProviderEndpoint, NotSentError } from "@/lib/providers/call";
import { interpretProviderResponse, type Outcome } from "@/lib/providers/result";
import type { Vars } from "@/lib/providers/fill";

const REWARD_INELIGIBLE = "Complete an in-app purchase and verify this app before claiming your reward.";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "purchase");
  if (!auth.ok) return auth.response;

  const verification = await verifyAppCheckRequest(request);
  if (!verification.ok) {
    if (verification.reason === "not_configured") {
      return apiError("service_unavailable", "App verification is not configured yet.", 503);
    }
    return apiError("app_verification_failed", "Open the official VTU app and try again.", 403);
  }

  const body = await readJson(request);
  if (!body || typeof body.networkId !== "string" || !body.networkId.trim()) {
    return apiError("invalid_request", "Select the network for your registered number.", 400);
  }

  try {
    const eligibility = await getAppDownloadRewardEligibility(auth.ctx.customerId);
    const startsAt = eligibility.campaign.startsAt ? new Date(eligibility.campaign.startsAt).getTime() : null;
    const endsAt = eligibility.campaign.endsAt ? new Date(eligibility.campaign.endsAt).getTime() : null;
    const now = Date.now();
    const active =
      eligibility.campaign.enabled &&
      startsAt !== null &&
      now >= startsAt &&
      endsAt !== null &&
      now < endsAt;
    const verifiedForCampaign =
      active &&
      eligibility.installVerifiedAt !== null &&
      startsAt !== null &&
      new Date(eligibility.installVerifiedAt).getTime() >= startsAt;
    if (
      !active ||
      !verifiedForCampaign ||
      !eligibility.hasQualifyingPurchase ||
      !eligibility.registeredPhone ||
      !PHONE_PATTERN.test(eligibility.registeredPhone)
    ) {
      return apiError("reward_ineligible", REWARD_INELIGIBLE, 409);
    }

    const plan = await getAppDownloadRewardPlan(body.networkId);
    if (!plan) return apiError("plan_unavailable", "No 1GB plan is available for that network.", 409);
    const providerId = await pickDataProvider(plan.providerId);
    if (!providerId) {
      return apiError("provider_unavailable", "The reward cannot be delivered right now. Try again later.", 503);
    }

    const transactionId = newAppDownloadRewardTransactionId();
    const reservation = await reserveAppDownloadRewardClaim({
      customerId: auth.ctx.customerId,
      transactionId,
      networkId: plan.networkId,
      plan,
      phone: eligibility.registeredPhone,
    });
    if (reservation.kind === "inactive") {
      return apiError("campaign_inactive", "The 1GB app reward is not active right now.", 409);
    }
    if (reservation.kind === "cap_reached") {
      return apiError("campaign_full", "All rewards in this campaign have been claimed.", 409);
    }
    if (reservation.kind === "already_claimed") {
      return apiError("reward_ineligible", REWARD_INELIGIBLE, 409);
    }
    if (reservation.kind === "existing") {
      return apiOk({
        transactionId: reservation.transactionId,
        status: reservation.status,
        message:
          reservation.status === "success"
            ? "Your 1GB reward has been delivered."
            : "Your 1GB reward is being confirmed.",
      });
    }

    const providerVars: Vars = {
      phone: eligibility.registeredPhone,
      amount: plan.cost,
      network: plan.networkId,
      plan: plan.providerPlanId,
      reference: reservation.transactionId,
    };
    const routes: Route[] = [
      { providerId, vars: providerVars, cost: plan.cost },
      ...(await planAlternates("data", plan.id, providerId, providerVars)),
    ];

    let outcome: Outcome = "pending";
    let providerResponse: string | undefined;
    const recipient = groupPhone(eligibility.registeredPhone);

    for (let index = 0; index < routes.length; index += 1) {
      const route = routes[index];
      if (index > 0) {
        try {
          await switchProvider(reservation.transactionId, route.providerId, route.cost);
        } catch (error) {
          console.error("[app-download-reward] Could not switch provider", reservation.transactionId, error);
          break;
        }
      }

      let httpStatus: number | null = null;
      try {
        const result = await callProviderEndpoint(route.providerId, "data", route.vars);
        httpStatus = result.status;
        outcome = interpretProviderResponse(result);
        providerResponse = typeof result.data === "string" ? result.data : JSON.stringify(result.data);
      } catch (error) {
        providerResponse = error instanceof Error ? error.message : "Provider call failed";
        outcome = error instanceof NotSentError ? "failed" : "pending";
        console.error("[app-download-reward] Provider call did not complete", reservation.transactionId, error);
      }

      await recordAttempt({
        transactionId: reservation.transactionId,
        attempt: index + 1,
        providerId: route.providerId,
        outcome: outcome === "failed" ? "failed" : outcome,
        httpStatus,
      }).catch((error) =>
        console.error("[app-download-reward] Could not record provider attempt", reservation.transactionId, error),
      );
      if (outcome !== "failed") break;
    }

    await finishTransaction(reservation.transactionId, outcome, {
      reason: outcome === "failed" ? "The provider couldn't deliver the reward." : undefined,
      response: providerResponse,
    });
    after(() =>
      notify(auth.ctx.customerId, {
        id: `tx-${reservation.transactionId}`,
        category: "transaction",
        title: outcome === "success" ? "1GB reward delivered" : "1GB reward update",
        body:
          outcome === "success"
            ? `Your 1GB ${plan.networkName} reward was sent to your registered number.`
            : outcome === "pending"
              ? "Your 1GB reward is being confirmed with the network."
              : "We couldn't deliver your 1GB reward. You can try claiming again.",
        url: `/dashboard/transactions/${reservation.transactionId}`,
      }),
    );

    return apiOk({
      transactionId: reservation.transactionId,
      status: outcome,
      message:
        outcome === "success"
          ? `Your 1GB ${plan.networkName} reward was sent to ${recipient}.`
          : outcome === "pending"
            ? "Your reward is being confirmed with the network."
            : "We couldn't deliver the reward. You can try again.",
    });
  } catch (error) {
    console.error("[api] app download reward claim", error);
    return apiError("server_error", "Could not claim the app reward. Check your reward status before retrying.", 500);
  }
}
