import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getPool } from "@/lib/db";
import { getMilestonePlan, getMilestoneSettings, reserveMilestoneClaim } from "@/lib/db/referral-milestone";
import { pickDataProvider } from "@/lib/db/data-purchase";
import { planAlternates, recordAttempt, switchProvider, type Route } from "@/lib/db/failover";
import { finishTransaction } from "@/lib/db/transactions";
import { networkMismatchMessage } from "@/lib/network-prefix";
import { notify } from "@/lib/notify";
import { PHONE_PATTERN } from "@/lib/phone";
import { callProviderEndpoint, NotSentError } from "@/lib/providers/call";
import type { Vars } from "@/lib/providers/fill";
import { interpretProviderResponse, type Outcome } from "@/lib/providers/result";
import type { TransactionPlatform } from "@/lib/transaction-platform";

export type MilestoneClaimResult =
  | { ok: true; status: "success" | "pending"; message: string }
  | { ok: false; error: string };

export async function claimReferralMilestone(
  customerId: string,
  networkId: string,
  platform: TransactionPlatform,
): Promise<MilestoneClaimResult> {
  const settings = await getMilestoneSettings();
  if (!settings.enabled) return { ok: false, error: "This reward isn't available right now." };

  const { rows } = await getPool().query<{ phone: string | null; status: string }>(
    "select phone,status from customers where id=$1",
    [customerId],
  );
  const customer = rows[0];
  if (!customer || customer.status !== "active") {
    return { ok: false, error: "Your account is suspended or unavailable." };
  }
  if (!customer.phone || !PHONE_PATTERN.test(customer.phone)) {
    return { ok: false, error: "Add a valid phone number to your profile before claiming." };
  }

  const plan = await getMilestonePlan(networkId, settings.dataSizeMb);
  if (!plan) return { ok: false, error: "That network can't deliver this reward right now." };
  const mismatch = networkMismatchMessage(customer.phone, plan.networkId, plan.networkName);
  if (mismatch) return { ok: false, error: mismatch };
  const providerId = await pickDataProvider(plan.providerId);
  if (!providerId) return { ok: false, error: "The reward can't be delivered right now. Try again later." };

  const transactionId = randomUUID();
  const reservation = await reserveMilestoneClaim({
    customerId,
    transactionId,
    plan,
    providerId,
    phone: customer.phone,
    platform,
  });
  switch (reservation.kind) {
    case "disabled":
      return { ok: false, error: "This reward isn't available right now." };
    case "blocked":
      return { ok: false, error: "Your account is suspended or unavailable." };
    case "pending":
      return { ok: false, error: "Your last reward is still being confirmed." };
    case "cap_reached":
      return { ok: false, error: "This reward has run out." };
    case "unavailable":
      return {
        ok: false,
        error: `Refer ${reservation.toNext} more ${reservation.toNext === 1 ? "friend" : "friends"} to unlock this reward.`,
      };
  }

  const vars: Vars = {
    phone: customer.phone,
    amount: plan.cost,
    network: plan.networkId,
    plan: plan.providerPlanId,
    reference: transactionId,
  };
  const routes: Route[] = [
    { providerId, vars, cost: plan.cost },
    ...(await planAlternates("data", plan.id, providerId, vars)),
  ];

  let outcome: Outcome = "pending";
  let response: string | undefined;
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index];
    if (index > 0) {
      try {
        await switchProvider(transactionId, route.providerId, route.cost);
      } catch (error) {
        console.error("[referral-milestone] switch failed", transactionId, error);
        break;
      }
    }
    let httpStatus: number | null = null;
    try {
      const result = await callProviderEndpoint(route.providerId, "data", route.vars);
      httpStatus = result.status;
      outcome = interpretProviderResponse(result);
      response = typeof result.data === "string" ? result.data : JSON.stringify(result.data);
    } catch (error) {
      response = error instanceof Error ? error.message : "Provider call failed";
      outcome = error instanceof NotSentError ? "failed" : "pending";
      console.error("[referral-milestone] provider call incomplete", transactionId, error);
    }
    await recordAttempt({
      transactionId,
      attempt: index + 1,
      providerId: route.providerId,
      outcome,
      httpStatus,
    }).catch((error) => console.error("[referral-milestone] attempt not recorded", transactionId, error));
    if (outcome !== "failed") break;
  }

  await finishTransaction(transactionId, outcome, {
    reason: outcome === "failed" ? "The provider couldn't deliver the reward." : undefined,
    response,
  });
  after(() =>
    notify(customerId, {
      id: `tx-${transactionId}-${outcome}`,
      category: "transaction",
      title: outcome === "success" ? "Referral reward delivered" : "Referral reward update",
      body:
        outcome === "success"
          ? `${plan.size} ${plan.networkName} was sent to your registered number.`
          : outcome === "pending"
            ? "Your referral reward is being confirmed with the network."
            : "We couldn't deliver your referral reward. You can try claiming again.",
      url: `/dashboard/transactions/${transactionId}`,
    }),
  );

  if (outcome === "failed") {
    return { ok: false, error: "We couldn't deliver the reward. You can try again." };
  }
  return {
    ok: true,
    status: outcome,
    message:
      outcome === "success"
        ? `${plan.size} ${plan.networkName} was sent to your registered number.`
        : "Your reward is being confirmed with the network.",
  };
}
