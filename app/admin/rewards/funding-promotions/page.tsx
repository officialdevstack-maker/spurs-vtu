import type { Metadata } from "next";
import { connection } from "next/server";
import { FundingPromotionsManager } from "@/components/admin/funding-promotions-manager";
import { requirePermission } from "@/lib/admin/auth";
import { listFundingPromotions } from "@/lib/db/funding-promotions";

export const metadata: Metadata = { title: "Funding promotions | Spur VTU" };

export default async function FundingPromotionsPage() {
  await connection();
  await requirePermission("settings.manage");
  const promotions = await listFundingPromotions();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Funding promotions
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Review existing funding rewards, then add a code-based or automatic promotion. Percentage rewards use the amount credited after fees.
        </p>
      </header>
      <FundingPromotionsManager promotions={promotions} canManage />
    </div>
  );
}
