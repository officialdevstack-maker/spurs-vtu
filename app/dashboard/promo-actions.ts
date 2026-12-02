"use server";

import { isPromoService } from "@/lib/admin/promotions";
import { quotePromotionEvent } from "@/lib/promotion-events";
import { quotePromo } from "@/lib/promotions";
import { requireSpursUser } from "@/lib/spurs";

export type PromoPreview =
  | { ok: true; source: "code"; code: string; basePrice: number; discount: number; finalPrice: number }
  | { ok: true; source: "event"; name: string; basePrice: number; discount: number; finalPrice: number }
  | { ok: false; source: "code"; basePrice: number; error: string };

export async function previewPromo(input: unknown): Promise<PromoPreview> {
  const user = await requireSpursUser();
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const { code, service, price } = raw;
  if (
    typeof code !== "string" || code.length > 40 ||
    !isPromoService(service) ||
    typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 10_000_000
  ) {
    return { ok: false, source: "code", basePrice: typeof price === "number" ? price : 0, error: "Enter a valid code." };
  }
  const quote = await quotePromo({ code, customerId: user.sub, service, price, cost: null });
  return quote.ok
    ? { ok: true, source: "code", code: quote.code, basePrice: price, discount: quote.discount, finalPrice: quote.finalPrice }
    : { ...quote, source: "code", basePrice: price };
}

export async function previewPromotionEvent(input: unknown): Promise<Extract<PromoPreview, { source: "event" }> | null> {
  const user = await requireSpursUser();
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const { service, price } = raw;
  if (
    !isPromoService(service) ||
    typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 10_000_000
  ) {
    return null;
  }
  const quote = await quotePromotionEvent({ customerId: user.sub, service, price, cost: null });
  return quote
    ? {
        ok: true,
        source: "event",
        name: quote.name,
        basePrice: price,
        discount: quote.discount,
        finalPrice: quote.finalPrice,
      }
    : null;
}
