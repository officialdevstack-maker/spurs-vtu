import { after } from "next/server";
import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk, readJson } from "@/lib/api/response";
import { verifyAppInstallation } from "@/lib/app-check";
import {
  claimAppDownloadCashReward,
  getAppDownloadRewardAirtime,
  getAppDownloadRewardEligibility,
  getAppDownloadRewardPlan,
  newAppDownloadRewardTransactionId,
  reserveAppDownloadRewardClaim,
} from "@/lib/db/app-download-reward";
import { airtimeAlternates, planAlternates, recordAttempt, switchProvider, type Route } from "@/lib/db/failover";
import { pickAirtimeProvider } from "@/lib/db/airtime-purchase";
import { pickDataProvider } from "@/lib/db/data-purchase";
import { finishTransaction } from "@/lib/db/transactions";
import { formatNumber } from "@/lib/format";
import { groupPhone, PHONE_PATTERN } from "@/lib/phone";
import { notify } from "@/lib/notify";
import { callProviderEndpoint, NotSentError } from "@/lib/providers/call";
import { interpretProviderResponse, type Outcome } from "@/lib/providers/result";
import type { Vars } from "@/lib/providers/fill";

const rewardIneligibleMessage = (minimumPurchase: number) =>
  minimumPurchase > 0
    ? `Register this app installation and complete an in-app purchase of at least ₦${formatNumber(minimumPurchase)} before claiming your reward.`
    : "Register this app installation and complete an in-app purchase before claiming your reward.";
const unavailable = (message: string) => apiError("plan_unavailable", message, 409);

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "purchase");
  if (!auth.ok) return auth.response;

  const verification = await verifyAppInstallation(request, auth.ctx.customerId);
  if (!verification.ok) {
    if (verification.reason === "unavailable") {
      return apiError("service_unavailable", "App verification is temporarily unavailable.", 503);
    }
    return apiError("app_verification_failed", "Register this app installation and try again.", 403);
  }

  const body = await readJson(request);
  if (!body) return apiError("invalid_request", "Send a JSON body.", 400);

  try {
    const eligibility = await getAppDownloadRewardEligibility(auth.ctx.customerId);
    const campaign = eligibility.campaign;
    const rewardIneligible = rewardIneligibleMessage(campaign.minimumPurchase);
    const startsAt = campaign.startsAt ? new Date(campaign.startsAt).getTime() : null;
    const endsAt = campaign.endsAt ? new Date(campaign.endsAt).getTime() : null;
    const now = Date.now();
    const active =
      campaign.enabled &&
      startsAt !== null &&
      now >= startsAt &&
      endsAt !== null &&
      now < endsAt;
    const verifiedForCampaign =
      active &&
      eligibility.installVerifiedAt !== null &&
      startsAt !== null &&
      new Date(eligibility.installVerifiedAt).getTime() >= startsAt;
    if (!active || !verifiedForCampaign || !eligibility.hasQualifyingPurchase) {
      return apiError("reward_ineligible", rewardIneligible, 409);
    }

    if (campaign.rewardType === "cashback" || campaign.rewardType === "wallet") {
      const result = await claimAppDownloadCashReward(auth.ctx.customerId);
      if (result.kind === "inactive") return apiError("campaign_inactive", "The app reward is not active.", 409);
      if (result.kind === "cap_reached") return apiError("campaign_full", "All rewards in this campaign have been claimed.", 409);
      if (result.kind === "ineligible") return apiError("reward_ineligible", rewardIneligible, 409);
      if (result.kind === "wrong_reward") return apiError("campaign_changed", "The reward settings changed. Refresh and try again.", 409);
      if (result.kind === "already_claimed") return apiError("already_claimed", "You have already claimed this app reward.", 409);
      const rewardLabel = result.rewardType === "wallet" ? "wallet credit" : "cashback";
      return apiOk({
        transactionId: null,
        status: result.status,
        message: `Your ${rewardLabel} reward of ₦${formatNumber(result.amount)} has been credited.`,
      });
    }

    if (!eligibility.registeredPhone || !PHONE_PATTERN.test(eligibility.registeredPhone)) {
      return apiError("phone_required", "Add a valid phone number to your profile before claiming.", 409);
    }
    if (typeof body.networkId !== "string" || !body.networkId.trim()) {
      return apiError("invalid_request", "Select the network for your registered number.", 400);
    }

    let service: "airtime" | "data";
    let networkId: string;
    let title: string;
    let cost: number | null;
    let planId: string | null = null;
    let providerId: string | null;
    let providerVars: Vars;
    let routes: Route[];
    let networkName: string;

    if (campaign.rewardType === "data") {
      const plan = await getAppDownloadRewardPlan(body.networkId, campaign.dataSizeMb);
      if (!plan) return unavailable(`No ${planSize(campaign.dataSizeMb)} plan is available for that network.`);
      providerId = await pickDataProvider(plan.providerId);
      if (!providerId) {
        return apiError("provider_unavailable", "The reward cannot be delivered right now. Try again later.", 503);
      }
      service = "data";
      networkId = plan.networkId;
      networkName = plan.networkName;
      title = `${plan.size} ${plan.networkName} app reward`;
      cost = plan.cost;
      planId = plan.id;
      providerVars = {
        phone: eligibility.registeredPhone,
        amount: plan.cost,
        network: plan.networkId,
        plan: plan.providerPlanId,
        reference: "",
      };
      routes = [];
    } else {
      const quote = await getAppDownloadRewardAirtime(body.networkId, campaign.rewardValue);
      if (!quote) return unavailable("Airtime is not available for that network at the moment.");
      providerId = await pickAirtimeProvider(quote.providerId);
      if (!providerId) {
        return apiError("provider_unavailable", "The reward cannot be delivered right now. Try again later.", 503);
      }
      service = "airtime";
      networkId = quote.networkId;
      networkName = quote.networkName;
      title = `₦${formatNumber(campaign.rewardValue)} ${quote.networkName} app reward airtime`;
      cost =
        quote.providerDiscount === null
          ? null
          : Math.round(campaign.rewardValue * (1 - quote.providerDiscount / 100) * 100) / 100;
      providerVars = {
        phone: eligibility.registeredPhone,
        amount: campaign.rewardValue,
        network: quote.networkId,
        type: quote.typeLabel,
        plan: null,
        reference: "",
      };
      routes = [];
    }

    const transactionId = newAppDownloadRewardTransactionId();
    providerVars.reference = transactionId;
    const reservation = await reserveAppDownloadRewardClaim({
      customerId: auth.ctx.customerId,
      transactionId,
      service,
      title,
      cost,
      networkId,
      planId,
      providerId,
      phone: eligibility.registeredPhone,
    });
    if (reservation.kind === "inactive") {
      return apiError("campaign_inactive", "The app reward is not active right now.", 409);
    }
    if (reservation.kind === "cap_reached") {
      return apiError("campaign_full", "All rewards in this campaign have been claimed.", 409);
    }
    if (reservation.kind === "already_claimed") {
      return apiError("reward_ineligible", rewardIneligible, 409);
    }
    if (reservation.kind === "existing") {
      return apiOk({
        transactionId: reservation.transactionId,
        status: reservation.status,
        message: reservation.status === "success"
          ? "Your app reward has been delivered."
          : "Your app reward is being confirmed.",
      });
    }

    routes = service === "data"
      ? [
          { providerId, vars: providerVars, cost },
          ...(await planAlternates("data", planId!, providerId, providerVars)),
        ]
      : await airtimeAlternates(providerId, providerVars);
    if (routes.length === 0) routes = [{ providerId, vars: providerVars, cost }];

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
        const result = await callProviderEndpoint(route.providerId, service, route.vars);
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
    const rewardName = service === "airtime" ? "airtime" : "data";
    after(() =>
      notify(auth.ctx.customerId, {
        id: `tx-${reservation.transactionId}-${outcome}`,
        category: "transaction",
        title: outcome === "success" ? "App reward delivered" : "App reward update",
        body:
          outcome === "success"
            ? `Your ${rewardName} reward was sent to your registered number.`
            : outcome === "pending"
              ? "Your app reward is being confirmed with the network."
              : "We couldn't deliver your app reward. You can try claiming again.",
        url: `/dashboard/transactions/${reservation.transactionId}`,
      }),
    );

    return apiOk({
      transactionId: reservation.transactionId,
      status: outcome,
      message: outcome === "success"
        ? `Your ${rewardName} reward was sent to ${recipient} on ${networkName}.`
        : outcome === "pending"
          ? "Your reward is being confirmed with the network."
          : "We couldn't deliver the reward. You can try again.",
    });
  } catch (error) {
    console.error("[api] app download reward claim", error);
    return apiError("server_error", "Could not claim the app reward. Check your reward status before retrying.", 500);
  }
}

function planSize(sizeMb: number): string {
  return sizeMb % 1024 === 0 ? `${sizeMb / 1024}GB` : `${sizeMb}MB`;
}
