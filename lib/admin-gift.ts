import "server-only";
import { after } from "next/server";
import { getPurchasablePlan, pickDataProvider } from "@/lib/db/data-purchase";
import { planAlternates, recordAttempt, switchProvider, type Route } from "@/lib/db/failover";
import { finishTransaction, startTransaction } from "@/lib/db/transactions";
import { networkMismatchMessage } from "@/lib/network-prefix";
import { notify } from "@/lib/notify";
import { PHONE_PATTERN } from "@/lib/phone";
import { callProviderEndpoint, NotSentError } from "@/lib/providers/call";
import { interpretProviderResponse, type Outcome } from "@/lib/providers/result";
import { REFERENCE } from "@/lib/purchase/execute";

export type GiftResult =
  | { ok: true; status: "success" | "pending"; reference: string; message: string }
  | { ok: false; error: string };

export async function sendDataGift(input: {
  customerId: string;
  planId: string;
  phone: string;
  reference: string;
  skipNetworkCheck: boolean;
}): Promise<GiftResult> {
  if (!REFERENCE.test(input.reference)) return { ok: false, error: "That request isn't valid. Refresh and try again." };
  if (!PHONE_PATTERN.test(input.phone)) return { ok: false, error: "Enter an 11-digit phone number." };

  const plan = await getPurchasablePlan(input.planId);
  if (!plan) return { ok: false, error: "That plan isn't available." };
  const mismatch = input.skipNetworkCheck
    ? null
    : networkMismatchMessage(input.phone, plan.networkId, plan.networkName);
  if (mismatch) return { ok: false, error: mismatch };
  const providerId = await pickDataProvider(plan.providerId);
  if (!providerId) return { ok: false, error: "No provider can deliver this plan right now." };

  const started = await startTransaction({
    id: input.reference,
    customerId: input.customerId,
    service: "data",
    title: `${plan.size} ${plan.networkName} ${plan.typeLabel} (gift)`,
    detail: input.phone,
    amount: 0,
    cost: plan.cost,
    networkId: plan.networkId,
    planId: plan.id,
    providerId,
    phone: input.phone,
    platform: "admin",
  });
  if (!started) return { ok: false, error: "This gift was already submitted. Check the customer's history." };

  const vars = {
    phone: input.phone,
    amount: plan.cost,
    network: plan.networkId,
    plan: plan.providerPlanId,
    reference: input.reference,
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
        await switchProvider(input.reference, route.providerId, route.cost);
      } catch {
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
    }
    await recordAttempt({
      transactionId: input.reference,
      attempt: index + 1,
      providerId: route.providerId,
      outcome,
      httpStatus,
    }).catch((error) => console.error("[admin-gift] attempt not recorded", input.reference, error));
    if (outcome !== "failed") break;
  }

  await finishTransaction(input.reference, outcome, {
    reason: outcome === "failed" ? "The provider couldn't deliver the data." : undefined,
    response,
  });
  if (outcome === "failed") {
    return { ok: false, error: "The provider couldn't deliver it. Nothing was charged. You can try again with a new request." };
  }

  after(() =>
    notify(input.customerId, {
      id: `tx-${input.reference}-${outcome}`,
      category: "transaction",
      title: outcome === "success" ? "Free data delivered" : "Free data on its way",
      body: `${plan.size} ${plan.networkName} ${outcome === "success" ? "was sent to" : "is being sent to"} ${input.phone}.`,
      url: `/dashboard/transactions/${input.reference}`,
    }),
  );
  return {
    ok: true,
    status: outcome,
    reference: input.reference,
    message: outcome === "success" ? `${plan.size} sent to ${input.phone}.` : "Sent, waiting for the network to confirm.",
  };
}
