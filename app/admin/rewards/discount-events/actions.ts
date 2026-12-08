"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { isPromoService, type PromoKind, type PromoService } from "@/lib/admin/promotions";
import {
  isPromotionAudience,
  PROMOTION_EVENTS_PATH,
  type PromotionEventFields,
} from "@/lib/admin/promotion-events";
import { recordAudit } from "@/lib/db/audit";
import * as db from "@/lib/db/promotion-events";

export type PromotionEventActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): PromotionEventActionResult => ({ ok: false, error });

function parseDate(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function parseFields(input: unknown): PromotionEventFields | string {
  if (!input || typeof input !== "object") return "Check the event details and try again.";
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 80) return "Enter an event name up to 80 characters.";
  const description = typeof raw.description === "string" ? raw.description.trim() : "";
  if (description.length > 160) return "The description can be up to 160 characters.";
  if (raw.kind !== "percent" && raw.kind !== "fixed") return "Choose percent or fixed.";
  const kind: PromoKind = raw.kind;
  const maxValue = kind === "percent" ? 100 : 100_000;
  if (typeof raw.value !== "number" || !Number.isFinite(raw.value) || raw.value <= 0 || raw.value > maxValue) {
    return kind === "percent"
      ? "The percentage must be above 0 and up to 100."
      : "Enter a discount from ₦0.01 to ₦100,000.";
  }
  const maxDiscount = raw.maxDiscount ?? null;
  if (
    maxDiscount !== null &&
    (typeof maxDiscount !== "number" || !Number.isFinite(maxDiscount) || maxDiscount <= 0 || maxDiscount > 100_000)
  ) return "The discount cap must be above 0 and no more than ₦100,000.";
  if (!isPromotionAudience(raw.audience)) return "Choose who can use this event.";
  if (!Array.isArray(raw.services) || !raw.services.every(isPromoService)) {
    return "Check the services and try again.";
  }
  const startsAt = parseDate(raw.startsAt);
  const expiresAt = parseDate(raw.expiresAt);
  if (startsAt === undefined || expiresAt === undefined) return "Check the dates and try again.";
  if (startsAt && expiresAt && expiresAt <= startsAt) return "The end date must be after the start date.";
  if (typeof raw.active !== "boolean") return "Check the event details and try again.";
  const services = [...new Set(raw.services as PromoService[])];
  return {
    name,
    description,
    kind,
    value: Math.round(raw.value * 100) / 100,
    maxDiscount: maxDiscount === null ? null : Math.round(maxDiscount * 100) / 100,
    audience: raw.audience,
    services,
    startsAt,
    expiresAt,
    active: raw.active,
  };
}

async function run(
  action: () => Promise<boolean>,
  audit: () => Promise<void>,
): Promise<PromotionEventActionResult> {
  try {
    if (!(await action())) return fail("That event no longer exists. Refresh the page.");
    await audit();
    revalidatePath(PROMOTION_EVENTS_PATH);
    return { ok: true };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "23503") return fail("This event has been used, so it can't be deleted. Turn it off instead.");
    console.error("[promotion-events]", error);
    return fail("Something went wrong saving that. Try again.");
  }
}

export async function createPromotionEvent(input: unknown): Promise<PromotionEventActionResult> {
  const admin = await requirePermission("products.manage");
  const fields = parseFields(input);
  if (typeof fields === "string") return fail(fields);
  const id = randomUUID();
  return run(
    () => db.createPromotionEvent(id, fields),
    () => recordAudit(admin, {
      action: "promotion_event.create",
      target: id,
      summary: `Created promotional event ${fields.name}`,
      meta: { ...fields },
    }),
  );
}

export async function updatePromotionEvent(
  id: string,
  input: unknown,
): Promise<PromotionEventActionResult> {
  const admin = await requirePermission("products.manage");
  if (typeof id !== "string" || !id) return fail("That change isn't valid. Refresh the page and try again.");
  const fields = parseFields(input);
  if (typeof fields === "string") return fail(fields);
  return run(
    () => db.updatePromotionEvent(id, fields),
    () => recordAudit(admin, {
      action: "promotion_event.update",
      target: id,
      summary: `Updated promotional event ${fields.name}`,
      meta: { ...fields },
    }),
  );
}

export async function setPromotionEventActive(
  id: string,
  active: boolean,
): Promise<PromotionEventActionResult> {
  const admin = await requirePermission("products.manage");
  if (typeof id !== "string" || !id || typeof active !== "boolean") {
    return fail("That change isn't valid. Refresh the page and try again.");
  }
  return run(
    () => db.setPromotionEventActive(id, active),
    () => recordAudit(admin, {
      action: "promotion_event.toggle",
      target: id,
      summary: `${active ? "Turned on" : "Turned off"} a promotional event`,
      meta: { active },
    }),
  );
}

export async function removePromotionEvent(id: string): Promise<PromotionEventActionResult> {
  const admin = await requirePermission("products.manage");
  if (typeof id !== "string" || !id) return fail("That change isn't valid. Refresh the page and try again.");
  return run(
    () => db.deletePromotionEvent(id),
    () => recordAudit(admin, {
      action: "promotion_event.delete",
      target: id,
      summary: "Deleted a promotional event",
    }),
  );
}
