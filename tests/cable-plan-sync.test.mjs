import assert from "node:assert/strict";
import test from "node:test";
import { calculateCablePlanPriceUpdates } from "../lib/admin/cable-plan-sync.ts";

test("sync matching uses operator, provider and plan IDs, and picks the lowest duplicate price", () => {
  const result = calculateCablePlanPriceUpdates(
    "Star Times",
    [
      { providerId: "provider-a", planId: "7", cableName: "STAR-TIMES", planName: "Bouquet", planPrice: 125 },
      { providerId: "provider-a", planId: "7", cableName: "Star Times", planName: "Bouquet", planPrice: 110 },
      { providerId: "provider-b", planId: "55", cableName: "Startimes", planName: "Bouquet", planPrice: 220 },
      { providerId: "provider-a", planId: "9", cableName: "DSTV", planName: "Unrelated", planPrice: 50 },
    ],
    [
      { id: "primary-match", providerId: "provider-a", providerPlanId: "7" },
      { id: "fallback-only", providerId: "provider-a", providerPlanId: "8" },
      { id: "no-provider", providerId: null, providerPlanId: "" },
      { id: "no-catalog-match", providerId: "provider-c", providerPlanId: "9" },
    ],
    [
      { planId: "fallback-only", providerId: "provider-b", providerPlanId: "55" },
      { planId: "no-catalog-match", providerId: "provider-b", providerPlanId: "missing" },
    ],
  );

  assert.deepEqual(result, {
    primary: [{ planId: "primary-match", cost: 110 }],
    fallbacks: [{ planId: "fallback-only", providerId: "provider-b", providerPlanId: "55", cost: 220 }],
    skipped: 2,
  });
});

test("sync matching leaves costs untouched when the operator has no matching catalog rows", () => {
  const result = calculateCablePlanPriceUpdates(
    "GOtv",
    [{ providerId: "provider-a", planId: "1", cableName: "DSTV", planName: "Bouquet", planPrice: 100 }],
    [{ id: "plan", providerId: "provider-a", providerPlanId: "1" }],
    [],
  );

  assert.deepEqual(result, { primary: [], fallbacks: [], skipped: 1 });
});
