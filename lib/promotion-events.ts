import "server-only";
import { computeDiscount } from "@/lib/admin/promotions";
import type { PromoService } from "@/lib/admin/promotions";
import { availablePromotionEvents, reservePromotionEvent } from "@/lib/db/promotion-events";

export type PromotionEventQuote = {
  eventId: string;
  name: string;
  discount: number;
  finalPrice: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

export async function quotePromotionEvent(input: {
  customerId: string;
  service: PromoService;
  price: number;
  cost: number | null;
}): Promise<PromotionEventQuote | null> {
  const events = await availablePromotionEvents(input.customerId, input.service);
  let best: PromotionEventQuote | null = null;
  for (const event of events) {
    const discount = computeDiscount(input.price, event, input.cost);
    if (discount > (best?.discount ?? 0)) {
      best = {
        eventId: event.id,
        name: event.name,
        discount,
        finalPrice: round2(input.price - discount),
      };
    }
  }
  return best;
}

export { reservePromotionEvent };
