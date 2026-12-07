import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requirePermission } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Rewards | Spur VTU" };

const rewards = [
  {
    title: "Cashback",
    description: "Configure earning rates and review customer cashback activity.",
    href: "/admin/products/cashback",
    activityHref: "/admin/products/cashback/activity",
  },
  {
    title: "Referrals",
    description: "Manage referral rewards and review who invited whom.",
    href: "/admin/products/referrals",
    activityHref: "/admin/products/referrals/activity",
  },
  {
    title: "Promo codes",
    description: "Create customer discount codes for purchases.",
    href: "/admin/products/promotions",
  },
  {
    title: "Discount events",
    description: "Schedule automatic discounts for selected customers and services.",
    href: "/admin/products/discount-events",
  },
  {
    title: "Funding promotions",
    description: "Reward customers for wallet deposits by code or automatically.",
    href: "/admin/products/funding-promotions",
  },
  {
    title: "App download reward",
    description: "Control the 1GB campaign for Android app users.",
    href: "/admin/products/app-download-reward",
  },
];

export default async function RewardsPage() {
  await connection();
  await requirePermission("products.view");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Rewards</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Manage customer incentives and promotions from one place.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {rewards.map((reward) => (
          <section
            key={reward.title}
            className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5"
          >
            <h2 className="font-semibold">{reward.title}</h2>
            <p className="mt-1 min-h-10 text-sm text-gray-600 dark:text-[#9FB3B7]">
              {reward.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href={reward.href}
                className="inline-flex h-10 items-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B]"
              >
                Configure
              </Link>
              {reward.activityHref && (
                <Link
                  href={reward.activityHref}
                  className="inline-flex h-10 items-center rounded-xl border border-gray-300 px-4 text-sm font-medium dark:border-white/15"
                >
                  View activity
                </Link>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
