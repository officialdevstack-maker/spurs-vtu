import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { CashbackManager } from "@/components/admin/cashback/manager";
import { MilestoneManager, ReferralsManager } from "@/components/admin/referrals/manager";
import { RewardTabs } from "@/components/admin/reward-tabs";
import { Bone } from "@/components/ui/skeletons";
import { getAdminAccess } from "@/lib/admin/auth";
import { BONUSES_PAGE, BONUS_TABS, resolveTab } from "@/lib/admin/rewards";
import {
  getAppDownloadRewardDataOverrides,
  getAppDownloadRewardDataPlanOptions,
  getAppDownloadRewardSettings,
  getAppDownloadRewardStats,
} from "@/lib/db/app-download-reward";
import { getCashbackSettings } from "@/lib/db/cashback";
import { getReferralSettings } from "@/lib/db/referrals";
import {
  getMilestoneSettings,
  getMilestoneDataPlanOptions,
  getMilestoneDataOverrides,
} from "@/lib/db/referral-milestone";
import { ActivityTab } from "./activity";
import { AppDownloadRewardManager } from "./app-download-manager";

export const metadata: Metadata = { title: "Cashback & bonuses | Spur VTU" };

async function Content({
  tab,
  canManage,
  canAdjust,
}: {
  tab: string;
  canManage: boolean;
  canAdjust: boolean;
}) {
  switch (tab) {
    case "cashback":
      return <CashbackManager settings={await getCashbackSettings()} canManage={canManage} />;
    case "referrals": {
      const [referralSettings, milestoneSettings, dataPlanOptions, dataOverrides] = await Promise.all([
        getReferralSettings(),
        getMilestoneSettings(),
        getMilestoneDataPlanOptions(),
        getMilestoneDataOverrides(),
      ]);
      return (
        <div className="space-y-10">
          <ReferralsManager settings={referralSettings} canManage={canManage} />
          <MilestoneManager
            settings={milestoneSettings}
            canManage={canManage}
            dataPlanOptions={dataPlanOptions}
            dataOverrides={dataOverrides}
          />
        </div>
      );
    }
    case "app": {
      const [settings, stats, dataPlanOptions, dataOverrides] = await Promise.all([
        getAppDownloadRewardSettings(),
        getAppDownloadRewardStats(),
        getAppDownloadRewardDataPlanOptions(),
        getAppDownloadRewardDataOverrides(),
      ]);
      return (
        <AppDownloadRewardManager
          settings={settings}
          stats={stats}
          dataPlanOptions={dataPlanOptions}
          dataOverrides={dataOverrides}
        />
      );
    }
    default:
      return <ActivityTab canManage={canManage} canAdjust={canAdjust} />;
  }
}

export default async function BonusesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  await connection();
  const [{ permissions }, params] = await Promise.all([getAdminAccess(), searchParams]);
  const requested = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const { visible, active } = resolveTab(BONUS_TABS, requested, (permission) =>
    permissions.has(permission),
  );
  if (!active) notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Cashback &amp; bonuses
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">{active.hint}</p>
      </header>
      <RewardTabs base={BONUSES_PAGE} tabs={visible} active={active.id} />
      <Suspense key={active.id} fallback={<Bone className="h-96 w-full max-w-xl rounded-2xl" />}>
        <Content
          tab={active.id}
          canManage={permissions.has("products.manage")}
          canAdjust={permissions.has("settings.manage")}
        />
      </Suspense>
    </div>
  );
}
