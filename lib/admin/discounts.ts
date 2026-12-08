import type { Promo } from "@/lib/admin/promotions";
import type { PromotionEvent } from "@/lib/admin/promotion-events";
import { REWARD_PATHS } from "@/lib/admin/rewards";

export const DISCOUNTS_PATH = REWARD_PATHS.discounts;

export type DiscountMode = "code" | "automatic";

export type Discount =
  | { mode: "code"; promo: Promo }
  | { mode: "automatic"; event: PromotionEvent };

export type DiscountStatus = "Live" | "Scheduled" | "Off" | "Used up" | "Ended";

export function discountStatus(
  discount: {
    active: boolean;
    startsAt: string | null;
    expiresAt: string | null;
    used: number;
    limit: number | null;
  },
  now = Date.now(),
): DiscountStatus {
  if (!discount.active) return "Off";
  if (discount.limit !== null && discount.used >= discount.limit) return "Used up";
  if (discount.startsAt && new Date(discount.startsAt).getTime() > now) return "Scheduled";
  if (discount.expiresAt && new Date(discount.expiresAt).getTime() <= now) return "Ended";
  return "Live";
}
