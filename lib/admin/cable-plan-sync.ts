import type { ProviderCablePlanCatalogRow } from "@/lib/providers/bilalsadasub";

type CablePlanSyncRow = {
  id: string;
  providerId: string | null;
  providerPlanId: string;
};

type CableFallbackSyncRow = {
  planId: string;
  providerId: string;
  providerPlanId: string;
};

export type CablePlanPriceUpdates = {
  primary: { planId: string; cost: number }[];
  fallbacks: { planId: string; providerId: string; providerPlanId: string; cost: number }[];
  skipped: number;
};

function normalizeCatalogName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function calculateCablePlanPriceUpdates(
  operatorName: string,
  catalogRows: ProviderCablePlanCatalogRow[],
  plans: CablePlanSyncRow[],
  fallbacks: CableFallbackSyncRow[],
): CablePlanPriceUpdates {
  const normalizedOperator = normalizeCatalogName(operatorName);
  const pricesByProviderPlan = new Map<string, number>();
  for (const row of catalogRows) {
    if (normalizeCatalogName(row.cableName) !== normalizedOperator) continue;
    const key = `${row.providerId}\u0000${row.planId}`;
    const current = pricesByProviderPlan.get(key);
    if (current === undefined || row.planPrice < current) pricesByProviderPlan.set(key, row.planPrice);
  }

  const primary: CablePlanPriceUpdates["primary"] = [];
  const fallbackUpdates: CablePlanPriceUpdates["fallbacks"] = [];
  const matchedPlanIds = new Set<string>();

  for (const plan of plans) {
    const cost = plan.providerId
      ? pricesByProviderPlan.get(`${plan.providerId}\u0000${plan.providerPlanId}`)
      : undefined;
    if (cost === undefined) continue;
    primary.push({ planId: plan.id, cost });
    matchedPlanIds.add(plan.id);
  }

  for (const fallback of fallbacks) {
    const cost = pricesByProviderPlan.get(`${fallback.providerId}\u0000${fallback.providerPlanId}`);
    if (cost === undefined) continue;
    fallbackUpdates.push({ ...fallback, cost });
    matchedPlanIds.add(fallback.planId);
  }

  return {
    primary,
    fallbacks: fallbackUpdates,
    skipped: plans.filter((plan) => !matchedPlanIds.has(plan.id)).length,
  };
}
