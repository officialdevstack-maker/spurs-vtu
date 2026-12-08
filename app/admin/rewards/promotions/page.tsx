import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FundingPromotionsManager } from "@/components/admin/funding-promotions-manager";
import { RewardTabs } from "@/components/admin/reward-tabs";
import { Bone } from "@/components/ui/skeletons";
import { getAdminAccess } from "@/lib/admin/auth";
import { PROMOTIONS_PAGE, PROMOTION_TABS, resolveTab } from "@/lib/admin/rewards";
import { listFundingPromotions } from "@/lib/db/funding-promotions";
import { listPromotionEvents } from "@/lib/db/promotion-events";
import { listPromos } from "@/lib/db/promotions";
import { PromotionEventsManager } from "../discount-events/manager";
import { PromotionsManager } from "./manager";

export const metadata: Metadata = { title: "Promotions | Spur VTU" };

async function Purchases({ canManage }: { canManage: boolean }) {
  const [promos, events] = await Promise.all([listPromos(), listPromotionEvents()]);
  return (
    <div className="space-y-10">
      <PromotionsManager promos={promos} canManage={canManage} />
      <PromotionEventsManager events={events} canManage={canManage} />
    </div>
  );
}

async function Deposits() {
  const promotions = await listFundingPromotions();
  return <FundingPromotionsManager promotions={promotions} canManage />;
}

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  await connection();
  const [{ permissions }, params] = await Promise.all([getAdminAccess(), searchParams]);
  const requested = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const { visible, active } = resolveTab(PROMOTION_TABS, requested, (permission) =>
    permissions.has(permission),
  );
  if (!active) notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Promotions
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">{active.hint}</p>
      </header>
      <RewardTabs base={PROMOTIONS_PAGE} tabs={visible} active={active.id} />
      <Suspense key={active.id} fallback={<Bone className="h-80 w-full rounded-2xl" />}>
        {active.id === "purchases" ? (
          <Purchases canManage={permissions.has("products.manage")} />
        ) : (
          <Deposits />
        )}
      </Suspense>
    </div>
  );
}
