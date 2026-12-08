import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminQuickLinks } from "@/components/admin/admin-quick-links";
import { AttentionQueue } from "@/components/admin/attention-queue";
import { RecentActivity } from "@/components/admin/recent-activity";
import { RevenueByService } from "@/components/admin/revenue-by-service";
import { OverviewCharts } from "@/components/admin/overview-charts";
import { PositionStrip, StatCards } from "@/components/admin/stat-cards";
import { getAdminOverview } from "@/lib/db/admin-overview";
import { getAttentionItems, getOverviewPulse } from "@/lib/db/admin-pulse";
import { formatLongDate, greetingFor } from "@/lib/format";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin/auth";
import { firstAccessiblePath } from "@/lib/admin/nav";
import type { Permission } from "@/lib/admin/permissions";
import { parseOverviewRange, type OverviewRange } from "@/lib/admin/overview-range";
import { Bone, OverviewSkeleton } from "@/components/ui/skeletons";

export const metadata: Metadata = { title: "Admin overview | Spur VTU" };

async function Attention({ permissions }: { permissions: Permission[] }) {
  const allowed = new Set(permissions);
  const items = await getAttentionItems((permission) => allowed.has(permission));
  return <AttentionQueue items={items} />;
}

async function Overview({
  permissions,
  includeProviderBalance,
  chartRange,
}: {
  permissions: Permission[];
  includeProviderBalance: boolean;
  chartRange: OverviewRange;
}) {
  const [data, pulse] = await Promise.all([
    getAdminOverview(includeProviderBalance, chartRange),
    getOverviewPulse(),
  ]);

  return (
    <>
      <div className="grid overflow-hidden rounded-3xl bg-[#12343B] text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <StatCards data={data} pulse={pulse} />
        <RevenueByService total={data.monthRevenue} byService={data.revenueByService} />
      </div>
      <PositionStrip data={data} />
      <OverviewCharts data={data} range={chartRange} />
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RecentActivity transactions={data.recent} />
        <AdminQuickLinks permissions={permissions} />
      </div>
    </>
  );
}

type OverviewSearchParams = { range?: string | string[] };
const single = (value: string | string[] | undefined) => (Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));

async function AdminOverviewContent({ searchParams }: { searchParams: Promise<OverviewSearchParams> }) {
  await connection();
  const { permissions } = await getAdminAccess();
  const chartRange = parseOverviewRange(single((await searchParams).range));
  if (!permissions.has("transactions.view")) {
    const home = firstAccessiblePath((permission) => permissions.has(permission));
    if (home) redirect(home);
    return (
      <p className="mx-auto max-w-6xl p-6 text-sm text-gray-600 dark:text-[#9FB3B7]">
        Your role doesn&apos;t include any admin pages yet. Ask an owner to update it.
      </p>
    );
  }
  const permissionList = [...permissions];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight sm:text-3xl">
          {greetingFor()}
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Admin overview for <time>{formatLongDate()}</time>
        </p>
      </header>

      <Suspense fallback={<Bone className="h-28 w-full rounded-2xl" />}>
        <Attention permissions={permissionList} />
      </Suspense>

      <Suspense fallback={<OverviewSkeleton />}>
        <Overview
          permissions={permissionList}
          includeProviderBalance={permissions.has("gateways.manage")}
          chartRange={chartRange}
        />
      </Suspense>
    </div>
  );
}

export default function AdminOverviewPage({ searchParams }: { searchParams: Promise<OverviewSearchParams> }) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <AdminOverviewContent searchParams={searchParams} />
    </Suspense>
  );
}