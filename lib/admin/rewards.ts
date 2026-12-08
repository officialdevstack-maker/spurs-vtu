import type { Permission } from "@/lib/admin/permissions";

export const REWARDS_PATH = "/admin/rewards";
export const PROMOTIONS_PAGE = `${REWARDS_PATH}/promotions`;
export const BONUSES_PAGE = `${REWARDS_PATH}/bonuses`;

export const REWARD_PATHS = {
  cashback: BONUSES_PAGE,
  cashbackActivity: BONUSES_PAGE,
  referrals: BONUSES_PAGE,
  referralActivity: BONUSES_PAGE,
  appDownloadReward: BONUSES_PAGE,
  promotions: PROMOTIONS_PAGE,
  discountEvents: PROMOTIONS_PAGE,
  fundingPromotions: PROMOTIONS_PAGE,
} as const;

export type RewardTab = {
  id: string;
  label: string;
  permission: Permission;
  hint: string;
};

export const PROMOTION_TABS = [
  {
    id: "purchases",
    label: "Purchases",
    permission: "products.view",
    hint: "Codes customers enter at checkout, and automatic discounts for selected customers and services. Cashback still applies to the discounted price.",
  },
  {
    id: "deposits",
    label: "Deposits",
    permission: "settings.manage",
    hint: "Bonuses for wallet deposits, by code or automatically. Percentage rewards use the amount credited after fees.",
  },
] as const satisfies readonly RewardTab[];

export const BONUS_TABS = [
  {
    id: "cashback",
    label: "Cashback",
    permission: "products.view",
    hint: "Customers earn cashback on successful purchases and can spend it at checkout. Keep rates below your margin.",
  },
  {
    id: "referrals",
    label: "Referrals",
    permission: "products.view",
    hint: "Rewards are paid as cashback after a referred customer's first qualifying purchase.",
  },
  {
    id: "app",
    label: "App download",
    permission: "settings.manage",
    hint: "Reward Android app users who verify the app and make a first in-app purchase.",
  },
  {
    id: "activity",
    label: "Activity",
    permission: "products.view",
    hint: "Everything customers earned, spent or had adjusted, and who invited whom.",
  },
] as const satisfies readonly RewardTab[];

export const REWARD_PAGES = [
  { title: "Promotions", href: PROMOTIONS_PAGE, tabs: PROMOTION_TABS },
  { title: "Cashback & bonuses", href: BONUSES_PAGE, tabs: BONUS_TABS },
] as const satisfies readonly {
  title: string;
  href: string;
  tabs: readonly RewardTab[];
}[];

export function resolveTab<T extends { id: string; permission: Permission }>(
  tabs: readonly T[],
  requested: string | undefined,
  can: (permission: Permission) => boolean,
) {
  const visible = tabs.filter((tab) => can(tab.permission));
  const active = visible.find((tab) => tab.id === requested) ?? visible[0] ?? null;
  return { visible, active };
}
