"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import {
  FUNDING_PROMO_CODE_PATTERN,
  type FundingPromotionInput,
  type FundingPromoStacking,
} from "@/lib/admin/funding-promotions";
import { PROMOTIONS_PAGE } from "@/lib/admin/rewards";
import { recordAudit } from "@/lib/db/audit";
import * as db from "@/lib/db/funding-promotions";

export type FundingPromoActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): FundingPromoActionResult => ({ ok: false, error });

function parseDate(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function parseInput(value: unknown): FundingPromotionInput | string {
  if (!value || typeof value !== "object") return "Check the promotion details and try again.";
  const raw = value as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 80) return "Enter a promotion name up to 80 characters.";
  if (raw.mode !== "code" && raw.mode !== "automatic") return "Choose a code or automatic promotion.";
  const code = raw.mode === "code" && typeof raw.code === "string" ? raw.code.trim().toUpperCase() : null;
  if (raw.mode === "code" && (!code || !FUNDING_PROMO_CODE_PATTERN.test(code))) {
    return "Codes must be 4–20 letters or numbers.";
  }
  if (raw.mode === "automatic" && raw.code !== null) return "Automatic promotions cannot have a code.";
  if (raw.rewardType !== "fixed" && raw.rewardType !== "percent") return "Choose a fixed or percentage reward.";
  const maxRewardValue = raw.rewardType === "percent" ? 100 : 100_000;
  if (typeof raw.rewardValue !== "number" || !Number.isFinite(raw.rewardValue) ||
      raw.rewardValue <= 0 || raw.rewardValue > maxRewardValue) {
    return raw.rewardType === "percent"
      ? "The reward percentage must be above 0 and up to 100."
      : "Enter a fixed reward from ₦0.01 to ₦100,000.";
  }
  const minDeposit = raw.minDeposit;
  if (typeof minDeposit !== "number" || !Number.isFinite(minDeposit) || minDeposit < 0 || minDeposit > 100_000_000) {
    return "Enter a minimum deposit from ₦0 to ₦100,000,000.";
  }
  const maxReward = raw.maxReward ?? null;
  if (maxReward !== null &&
      (typeof maxReward !== "number" || !Number.isFinite(maxReward) || maxReward <= 0 || maxReward > 100_000_000)) {
    return "Enter a reward cap above ₦0 and up to ₦100,000,000.";
  }
  if (raw.rewardType === "fixed" && maxReward !== null) return "A reward cap is only used for percentage rewards.";
  const totalLimit = raw.totalLimit ?? null;
  if (totalLimit !== null &&
      (typeof totalLimit !== "number" || !Number.isInteger(totalLimit) || totalLimit < 1 || totalLimit > 1_000_000)) {
    return "The total redemption limit must be between 1 and 1,000,000.";
  }
  if (typeof raw.perCustomerLimit !== "number" ||
      !Number.isInteger(raw.perCustomerLimit) || raw.perCustomerLimit < 1 || raw.perCustomerLimit > 1_000) {
    return "The per-customer limit must be between 1 and 1,000.";
  }
  const startsAt = parseDate(raw.startsAt);
  const expiresAt = parseDate(raw.expiresAt);
  if (startsAt === undefined || expiresAt === undefined) return "Check the promotion dates and try again.";
  if (startsAt && expiresAt && expiresAt <= startsAt) return "The end date must be after the start date.";
  if (typeof raw.active !== "boolean") return "Check the promotion details and try again.";

  return {
    name,
    mode: raw.mode,
    code,
    rewardType: raw.rewardType,
    rewardValue: Math.round(raw.rewardValue * 100) / 100,
    minDeposit: Math.round(minDeposit * 100) / 100,
    maxReward: maxReward === null ? null : Math.round(Number(maxReward) * 100) / 100,
    totalLimit: totalLimit === null ? null : Number(totalLimit),
    perCustomerLimit: Number(raw.perCustomerLimit),
    startsAt,
    expiresAt,
    active: raw.active,
  };
}

async function run(
  action: () => Promise<boolean>,
  audit: () => Promise<void>,
): Promise<FundingPromoActionResult> {
  try {
    if (!(await action())) return fail("That promotion no longer exists. Refresh the page.");
    await audit();
    revalidatePath("/admin/settings");
    revalidatePath(PROMOTIONS_PAGE);
    revalidatePath("/fund-wallet");
    return { ok: true };
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "23505") {
      return fail("That promotion code is already in use.");
    }
    if ((error as { code?: string } | null)?.code === "23503") {
      return fail("This promotion has redemptions, so it can't be deleted. Turn it off instead.");
    }
    console.error("[funding-promotions] Could not save promotion", error);
    return fail("Something went wrong saving that. Try again.");
  }
}

export async function saveFundingPromo(id: string | null, input: unknown): Promise<FundingPromoActionResult> {
  const admin = await requirePermission("settings.manage");
  if (id !== null && (typeof id !== "string" || !id || id.length > 100)) {
    return fail("That change isn't valid. Refresh the page and try again.");
  }
  const parsed = parseInput(input);
  if (typeof parsed === "string") return fail(parsed);
  const promotionId = id ?? randomUUID();
  return run(
    () => db.saveFundingPromotion(promotionId, parsed),
    () => recordAudit(admin, {
      action: id ? "funding_promo.update" : "funding_promo.create",
      target: promotionId,
      summary: `${id ? "Updated" : "Created"} funding promotion ${parsed.name}`,
      meta: { ...parsed },
    }),
  );
}

export async function setFundingPromoActive(id: string, active: boolean): Promise<FundingPromoActionResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !id || id.length > 100 || typeof active !== "boolean") {
    return fail("That change isn't valid. Refresh the page and try again.");
  }
  return run(
    () => db.setFundingPromotionActive(id, active),
    () => recordAudit(admin, {
      action: "funding_promo.toggle",
      target: id,
      summary: `${active ? "Turned on" : "Turned off"} a funding promotion`,
      meta: { active },
    }),
  );
}

export async function deleteFundingPromo(id: string): Promise<FundingPromoActionResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !id || id.length > 100) {
    return fail("That change isn't valid. Refresh the page and try again.");
  }
  return run(
    () => db.deleteFundingPromotion(id),
    () => recordAudit(admin, {
      action: "funding_promo.delete",
      target: id,
      summary: "Deleted a funding promotion",
    }),
  );
}

export async function saveFundingPromoStacking(mode: FundingPromoStacking): Promise<FundingPromoActionResult> {
  const admin = await requirePermission("settings.manage");
  if (mode !== "exclusive" && mode !== "stack") return fail("Choose a valid reward stacking rule.");
  try {
    await db.saveFundingPromotionSettings(mode);
    await recordAudit(admin, {
      action: "funding_promo.stacking",
      summary: `Set funding reward stacking to ${mode}`,
      meta: { mode },
    });
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (error) {
    console.error("[funding-promotions] Could not save stacking setting", error);
    return fail("Something went wrong saving that. Try again.");
  }
}
