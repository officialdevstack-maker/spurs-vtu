"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { CABLE_PATH } from "@/lib/admin/cable";
import type { CablePlanFallback } from "@/lib/admin/cable";
import * as db from "@/lib/db/cable";
import type { CablePlanFields } from "@/lib/db/cable";
import { recordAudit } from "@/lib/db/audit";
import { savePlanProviderCodes } from "@/lib/db/failover";
import { getCablePlanCatalogs } from "@/lib/providers/bilalsadasub";

export type ActionResult = { ok: true; id?: string; message?: string } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });
const BAD_INPUT = fail("That change isn't valid. Refresh the page and try again.");
const NOT_FOUND = fail("That item no longer exists. Refresh the page.");

const clean = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const round2 = (value: number) => Math.round(value * 100) / 100;

function dbError(error: unknown, fkMessage: string): ActionResult {
  const code = (error as { code?: string } | null)?.code;
  if (code === "23505") return fail("That already exists. Try a different name.");
  if (code === "23503") return fail(fkMessage);
  if (code === "BAD_PROVIDER") return fail("Pick a provider that has a cable endpoint, or choose any provider.");
  if (code === "BAD_OPERATOR") return NOT_FOUND;
  console.error("[cable-tv]", error);
  return fail("Something went wrong saving that. Try again.");
}

async function run(fn: () => Promise<boolean>, options: { id?: string; fk?: string; log?: () => Promise<void> } = {}): Promise<ActionResult> {
  try {
    if (!(await fn())) return NOT_FOUND;
    await options.log?.();
    revalidatePath(CABLE_PATH);
    return { ok: true, id: options.id };
  } catch (error) {
    return dbError(error, options.fk ?? "That is still in use, so it can't be changed.");
  }
}

export async function savePlanFallbacks(
  planId: string,
  input: { providerId: string; providerPlanId: string; cost: number }[],
): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!planId || !Array.isArray(input) || input.length > 10) return BAD_INPUT;
  const seen = new Set<string>();
  const codes: { providerId: string; providerPlanId: string; cost: number }[] = [];
  for (const code of input) {
    const providerPlanId = clean(code?.providerPlanId);
    if (
      !code ||
      typeof code.providerId !== "string" ||
      !code.providerId ||
      seen.has(code.providerId) ||
      !providerPlanId ||
      providerPlanId.length > 100
    ) return BAD_INPUT;
    if (typeof code.cost !== "number" || !Number.isFinite(code.cost) || code.cost < 0 || code.cost > 10_000_000) return BAD_INPUT;
    seen.add(code.providerId);
    codes.push({ providerId: code.providerId, providerPlanId, cost: round2(code.cost) });
  }
  return run(async () => {
    await savePlanProviderCodes("cable", planId, codes);
    return true;
  }, {
    fk: "That provider no longer exists. Refresh the page.",
    log: () => recordAudit(admin, {
      action: "plan.fallbacks.save",
      target: planId,
      summary: `Saved ${codes.length} fallback provider(s) for a cable plan`,
      meta: { service: "cable", providers: codes.map((code) => code.providerId) },
    }),
  });
}

export async function createOperator(name: string): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  const label = clean(name);
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!label || label.length > 40 || !id) {
    return fail("Enter an operator name using letters or numbers, up to 40 characters.");
  }
  return run(() => db.createOperator(id, label), { id, log: () => recordAudit(admin, { action: "cable.operator.create", target: id, summary: `Created cable operator ${label}` }) });
}

export async function renameOperator(operator: string, name: string): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  const label = clean(name);
  if (!operator || !label || label.length > 40) return fail("Enter an operator name up to 40 characters.");
  return run(() => db.renameOperator(operator, label), {
    log: () => recordAudit(admin, { action: "cable.operator.rename", target: operator, summary: `Renamed cable operator to ${label}` }),
  });
}

export async function setOperatorEnabled(operator: string, enabled: boolean): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!operator || typeof enabled !== "boolean") return BAD_INPUT;
  return run(() => db.setOperatorEnabled(operator, enabled), {
    log: () => recordAudit(admin, { action: "cable.operator.toggle", target: operator, summary: `${enabled ? "Enabled" : "Disabled"} cable operator ${operator}`, meta: { enabled } }),
  });
}

export async function removeOperator(operator: string): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!operator) return BAD_INPUT;
  return run(() => db.deleteOperator(operator), {
    log: () => recordAudit(admin, { action: "cable.operator.delete", target: operator, summary: `Deleted cable operator ${operator}` }),
  });
}

function parsePackagePrices(input: unknown) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 50) return null;

  const seen = new Set<string>();
  const result: { packageId: string; mode: "fixed" | "percent"; value: number }[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const { packageId, mode, value } = item as { packageId?: string; mode?: string; value?: number };
    if (typeof packageId !== "string" || !packageId || seen.has(packageId)) return null;
    if (mode !== "fixed" && mode !== "percent") return null;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > (mode === "percent" ? 100 : 10_000_000)
    ) {
      return null;
    }
    seen.add(packageId);
    result.push({ packageId, mode, value: round2(value) });
  }
  return result;
}

function parseFallbackProviders(
  input: unknown,
  primaryProviderId: string | null,
): CablePlanFallback[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 10) return null;

  const seen = new Set<string>();
  const fallbacks: CablePlanFallback[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const fallback = item as Partial<CablePlanFallback>;
    const providerId = clean(fallback.providerId);
    const providerPlanId = clean(fallback.providerPlanId);
    if (
      !providerId ||
      providerId === primaryProviderId ||
      seen.has(providerId) ||
      !providerPlanId ||
      providerPlanId.length > 100 ||
      typeof fallback.cost !== "number" ||
      !Number.isFinite(fallback.cost) ||
      fallback.cost < 0 ||
      fallback.cost > 10_000_000
    ) {
      return null;
    }
    seen.add(providerId);
    fallbacks.push({ providerId, providerPlanId, cost: round2(fallback.cost) });
  }
  return fallbacks;
}

function parsePlan(input: unknown): CablePlanFields | null {
  if (!input || typeof input !== "object") return null;
  const plan = input as Partial<CablePlanFields>;
  const name = clean(plan.name);
  const validity = clean(plan.validity);
  const providerPlanId = clean(plan.providerPlanId);
  if (!name || name.length > 100) return null;
  if (!validity || validity.length > 30) return null;
  if (plan.providerId !== null && typeof plan.providerId !== "string") return null;
  const providerId = plan.providerId?.trim() || null;
  if (providerId && !providerPlanId) return null;
  if (providerPlanId.length > 100) return null;
  const fallbackProviders = parseFallbackProviders(plan.fallbackProviders, providerId);
  if (!fallbackProviders) return null;
  const packagePrices = parsePackagePrices(plan.packagePrices);
  if (!packagePrices) return null;
  if (
    typeof plan.cost !== "number" ||
    !Number.isFinite(plan.cost) ||
    plan.cost < 0 ||
    plan.cost > 10_000_000 ||
    typeof plan.price !== "number" ||
    !Number.isFinite(plan.price) ||
    plan.price < 0 ||
    plan.price > 10_000_000 ||
    typeof plan.active !== "boolean"
  ) {
    return null;
  }

  return {
    name,
    validity,
    cost: round2(plan.cost),
    price: round2(plan.price),
    packagePrices,
    providerId,
    providerPlanId,
    fallbackProviders,
    active: plan.active,
  };
}

const PLAN_FK = "That operator, package or provider no longer exists. Refresh the page.";

export async function createPlan(operator: string, input: CablePlanFields): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  const plan = parsePlan(input);
  if (!operator || !plan) return fail("Check the bouquet details and try again.");
  return run(() => db.createCablePlan(operator, plan), { fk: PLAN_FK, log: () => recordAudit(admin, { action: "cable.plan.create", target: operator, summary: `Created a cable plan for ${operator}`, meta: { name: plan.name, cost: plan.cost, price: plan.price, fallbackProviders: plan.fallbackProviders.length } }) });
}

export async function updatePlan(operator: string, planId: string, input: CablePlanFields): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  const plan = parsePlan(input);
  if (!operator || !planId || !plan) return fail("Check the bouquet details and try again.");
  return run(() => db.updateCablePlan(operator, planId, plan), {
    fk: PLAN_FK,
    log: () => recordAudit(admin, { action: "cable.plan.update", target: planId, summary: `Updated cable plan on ${operator}`, meta: { operator, name: plan.name, cost: plan.cost, price: plan.price, providerId: plan.providerId, fallbackProviders: plan.fallbackProviders.length, active: plan.active } }),
  });
}

export async function setPlanActive(operator: string, planId: string, active: boolean): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!operator || !planId || typeof active !== "boolean") return BAD_INPUT;
  return run(() => db.setCablePlanActive(operator, planId, active), {
    log: () => recordAudit(admin, { action: "cable.plan.toggle", target: planId, summary: `${active ? "Activated" : "Deactivated"} a cable plan`, meta: { operator, active } }),
  });
}

export async function removePlan(operator: string, planId: string): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!operator || !planId) return BAD_INPUT;
  return run(() => db.deleteCablePlan(operator, planId), {
    log: () => recordAudit(admin, { action: "cable.plan.delete", target: planId, summary: `Deleted a cable plan on ${operator}`, meta: { operator } }),
  });
}

export async function syncCablePlanPrices(operatorId: string): Promise<ActionResult> {
  const admin = await requirePermission("products.manage");
  if (!operatorId || operatorId.length > 40) return BAD_INPUT;

  try {
    const catalogs = await getCablePlanCatalogs();
    const result = await db.syncProviderCablePlanPrices(operatorId, catalogs.plans);
    const unmatched = result.skipped
      ? ` ${result.skipped} bouquet${result.skipped === 1 ? " was" : "s were"} not matched to a provider plan ID.`
      : "";
    const message = `Compared ${catalogs.providerIds.length} provider catalog${catalogs.providerIds.length === 1 ? "" : "s"}. Updated costs for ${result.updated} bouquet${result.updated === 1 ? "" : "s"} and ${result.fallbackUpdated} fallback${result.fallbackUpdated === 1 ? "" : "s"}.${unmatched}`;
    await recordAudit(admin, {
      action: "cable.plan.sync.catalogs",
      target: operatorId,
      summary: "Synced provider cable plan costs",
      meta: {
        operatorId,
        providerIds: catalogs.providerIds,
        updated: result.updated,
        fallbackUpdated: result.fallbackUpdated,
        skipped: result.skipped,
      },
    });
    revalidatePath(CABLE_PATH);
    revalidatePath("/dashboard/cable");
    return { ok: true, message };
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "BAD_OPERATOR") return NOT_FOUND;
    console.error(
      "[cable-tv] Could not sync provider cable plan costs",
      error instanceof Error ? error.message : "Unknown error",
    );
    return fail(error instanceof Error ? error.message : "Could not sync provider cable plan costs.");
  }
}
