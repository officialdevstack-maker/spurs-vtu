export type FundingPromoMode = "code" | "automatic";
export type FundingRewardType = "fixed" | "percent";
export type FundingPromoStacking = "exclusive" | "stack";

export type FundingPromotion = {
  id: string;
  name: string;
  mode: FundingPromoMode;
  code: string | null;
  rewardType: FundingRewardType;
  rewardValue: number;
  minDeposit: number;
  maxReward: number | null;
  totalLimit: number | null;
  perCustomerLimit: number;
  startsAt: string | null;
  expiresAt: string | null;
  active: boolean;
  used: number;
};

export type FundingPromotionInput = Omit<FundingPromotion, "id" | "used">;

export type FundingPromotionSettings = {
  stackingMode: FundingPromoStacking;
};

export type CustomerFundingPromo = {
  code: string;
  name: string;
  rewardType: FundingRewardType;
  rewardValue: number;
  minDeposit: number;
};

export const FUNDING_PROMOTIONS_PATH = "/admin/settings";
export const FUNDING_PROMO_CODE_PATTERN = /^[A-Z0-9]{4,20}$/;
