import type { Permission } from "@/lib/admin/permissions";

export const REWARDS_PATH = "/admin/rewards";

export const REWARD_PATHS = {
  cashback: `${REWARDS_PATH}/cashback`,
  cashbackActivity: `${REWARDS_PATH}/cashback/activity`,
  referrals: `${REWARDS_PATH}/referrals`,
  referralActivity: `${REWARDS_PATH}/referrals/activity`,
  promotions: `${REWARDS_PATH}/promotions`,
  discountEvents: `${REWARDS_PATH}/discount-events`,
  fundingPromotions: `${REWARDS_PATH}/funding-promotions`,
  appDownloadReward: `${REWARDS_PATH}/app-download-reward`,
} as const;

export type RewardEntry = {
  title: string;
  description: string;
  href: string;
  permission: Permission;
  activity?: { label: string; href: string; permission: Permission };
};

export type RewardGroup = {
  id: string;
  label: string;
  summary: string;
  entries: RewardEntry[];
};

export const REWARD_GROUPS: RewardGroup[] = [
  {
    id: "promotions",
    label: "Promotions",
    summary: "Time-boxed offers with a start, an end and a cap. Customers enter a code or get them automatically.",
    entries: [
      {
        title: "Promo codes",
        description: "Codes customers enter at checkout for a discount.",
        href: REWARD_PATHS.promotions,
        permission: "products.view",
      },
      {
        title: "Discount events",
        description: "Scheduled discounts applied automatically to selected customers and services.",
        href: REWARD_PATHS.discountEvents,
        permission: "products.view",
      },
      {
        title: "Funding promotions",
        description: "Bonuses for wallet deposits, by code or automatically.",
        href: REWARD_PATHS.fundingPromotions,
        permission: "settings.manage",
      },
    ],
  },
  {
    id: "cashback",
    label: "Cashback",
    summary: "What customers earn on purchases and can spend at checkout.",
    entries: [
      {
        title: "Cashback",
        description: "Earning rates, minimum spend and monthly caps per service.",
        href: REWARD_PATHS.cashback,
        permission: "products.view",
        activity: {
          label: "Cashback activity",
          href: REWARD_PATHS.cashbackActivity,
          permission: "products.view",
        },
      },
    ],
  },
  {
    id: "growth",
    label: "Customer growth",
    summary: "One-off rewards paid after a customer's first qualifying action.",
    entries: [
      {
        title: "Referrals",
        description: "Reward customers and the friends they invite after a first purchase.",
        href: REWARD_PATHS.referrals,
        permission: "products.view",
        activity: {
          label: "Referral activity",
          href: REWARD_PATHS.referralActivity,
          permission: "products.view",
        },
      },
      {
        title: "App download reward",
        description: "Reward Android app users who verify the app and make a first in-app purchase.",
        href: REWARD_PATHS.appDownloadReward,
        permission: "settings.manage",
      },
    ],
  },
];
