import type { Metadata } from "next";
import { connection } from "next/server";
import { SiteSettingsManager } from "@/components/admin/site-settings-manager";
import { requirePermission } from "@/lib/admin/auth";
import { getFundingPromotionSettings, listFundingPromotions } from "@/lib/db/funding-promotions";
import { getSiteSettings } from "@/lib/db/site-settings";

export const metadata: Metadata = { title: "Site settings | Spur VTU" };

export default async function SiteSettingsPage() {
  await connection();
  await requirePermission("settings.manage");
  const [settings, promotions, promotionSettings] = await Promise.all([
    getSiteSettings(),
    listFundingPromotions(),
    getFundingPromotionSettings(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Site settings</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Manage site contact details, permanent funding settings, and wallet funding promotions.
        </p>
      </header>
      <SiteSettingsManager
        settings={settings}
        promotions={promotions}
        promotionSettings={promotionSettings}
      />
    </div>
  );
}
