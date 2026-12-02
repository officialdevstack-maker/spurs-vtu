"use server";

import { isPromoService } from "@/lib/admin/promotions";
import { quotePromotionEvent } from "@/lib/promotion-events";
import { requireSpursUser } from "@/lib/spurs";

export type DiscountEventPreview =
  | { ok: true; name: string; basePrice: number; discount: number; finalPrice: number }
  | { ok: false; basePrice: number; error: string };

export async function previewDiscountEvent(input: unknown): Promise<DiscountEventPreview | null> {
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
        name: quote.name,
        basePrice: price,
        discount: quote.discount,
        finalPrice: quote.finalPrice,
      }
    : null;
}
