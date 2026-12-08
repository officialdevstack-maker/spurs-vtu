import type { PromoKind, PromoService } from "@/lib/admin/promotions";
import { REWARD_PATHS } from "@/lib/admin/rewards";

export type PromotionAudience = "all" | "new" | "returning";

export type PromotionEvent = {
  id: string;
  name: string;
  description: string;
  kind: PromoKind;
  value: number;
  maxDiscount: number | null;
  audience: PromotionAudience;
  services: PromoService[];
  startsAt: string | null;
  expiresAt: string | null;
  active: boolean;
  used: number;
};

export type PromotionEventFields = Omit<PromotionEvent, "id" | "used">;

export const PROMOTION_EVENTS_PATH = REWARD_PATHS.discountEvents;

export const isPromotionAudience = (value: unknown): value is PromotionAudience =>
  value === "all" || value === "new" || value === "returning";

export const promotionAudienceLabel = (audience: PromotionAudience) => {
  if (audience === "new") return "New customers (no successful purchases)";
  if (audience === "returning") return "Returning customers";
  return "Everyone";
};
