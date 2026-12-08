import type { Metadata } from "next";
import { connection } from "next/server";
import { FundingPromotionsManager } from "@/components/admin/funding-promotions-manager";
import { requirePermission } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Add funding promotion | Spur VTU" };

export default async function NewFundingPromotionPage() {
  await connection();
  await requirePermission("settings.manage");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Add funding promotion
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Set up a code-based or automatic reward for confirmed wallet deposits.
        </p>
      </header>
      <FundingPromotionsManager promotions={[]} canManage createMode />
    </div>
  );
}
