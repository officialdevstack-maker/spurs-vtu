import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AdminQuickLinks } from "@/components/admin/admin-quick-links";
import { RecentActivity } from "@/components/admin/recent-activity";
import { RevenueByService } from "@/components/admin/revenue-by-service";
import { OverviewCharts } from "@/components/admin/overview-charts";
import { PositionStrip, StatCards } from "@/components/admin/stat-cards";
import { getAdminOverview } from "@/lib/db/admin-overview";
import { formatLongDate, greetingFor } from "@/lib/format";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin/auth";
import { firstAccessiblePath } from "@/lib/admin/nav";
import { OverviewSkeleton } from "@/components/ui/skeletons";

export const metadata: Metadata = { title: "Admin overview | Spur VTU" };

async function AdminOverviewContent() {
  await connection();
  const { permissions } = await getAdminAccess();
  if (!permissions.has("transactions.view")) {
    const home = firstAccessiblePath((permission) => permissions.has(permission));
    if (home) redirect(home);
    return (
      <p className="mx-auto max-w-6xl p-6 text-sm text-gray-600 dark:text-[#9FB3B7]">
        Your role doesn&apos;t include any admin pages yet. Ask an owner to update it.
      </p>
    );
  }
  const data = await getAdminOverview(permissions.has("gateways.manage"));
  const { pending, failed } = data.attention;
  const needsAttention = pending + failed > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight sm:text-3xl">
            {greetingFor()}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
            Admin overview for <time>{formatLongDate()}</time>
          </p>
        </div>

        <div role="status">
          {needsAttention ? (
            <Link
              href="/admin/transactions/list"
              className="group inline-flex items-center gap-3 rounded-full border border-[#F2B632]/60 bg-[#FFF8E1] py-2 pl-4 pr-3 text-sm font-medium text-[#5C4A12] outline-none transition-colors hover:bg-[#FFF1C2] focus-visible:ring-2 focus-visible:ring-[#12343B] focus-visible:ring-offset-2 dark:border-[#F2B632]/30 dark:bg-[#F2B632]/10 dark:text-[#D9C48A] dark:hover:bg-[#F2B632]/15 dark:focus-visible:ring-[#F2B632]"
            >
              <span aria-hidden="true" className="size-2 rounded-full bg-[#F2B632]" />
              {pending} pending, {failed} failed in the last 24 hours
              <span className="inline-flex items-center gap-1 font-semibold text-[#12343B] dark:text-[#F2B632]">
                Review
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              </span>
            </Link>
          ) : (
            <p className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
              <span aria-hidden="true" className="size-2 rounded-full bg-[#1E8E4F] dark:bg-[#4CC38A]" />
              No pending or failed transactions in the last 24 hours
            </p>
          )}
        </div>
      </header>

      <div className="grid overflow-hidden rounded-3xl bg-[#12343B] text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <StatCards data={data} />
        <RevenueByService total={data.monthRevenue} byService={data.revenueByService} />
      </div>

      <PositionStrip data={data} />

      <OverviewCharts data={data} />

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RecentActivity transactions={data.recent} />
        <AdminQuickLinks permissions={[...permissions]} />
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <AdminOverviewContent />
    </Suspense>
  );
}