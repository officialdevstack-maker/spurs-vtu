import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarDays } from "lucide-react";
import { AdminQuickLinks } from "@/components/admin/admin-quick-links";
import { RecentActivity } from "@/components/admin/recent-activity";
import { RevenueByService } from "@/components/admin/revenue-by-service";
import { StatCards } from "@/components/admin/stat-cards";
import { getAdminOverview } from "@/lib/db/admin-overview";
import { formatLongDate } from "@/lib/format";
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
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-col justify-between gap-5 rounded-3xl bg-[#12343B] p-6 text-white shadow-sm sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F2B632]">Admin workspace</p>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight sm:text-4xl">Overview</h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">A clear view of today&apos;s sales, balances, and service activity.</p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-medium">
          <CalendarDays className="size-4 text-[#F2B632]" aria-hidden="true" />
          <time>{formatLongDate()}</time>
        </div>
      </header>

      {needsAttention && (
        <div
          role="status"
          className="flex flex-col gap-4 rounded-2xl border border-[#F2B632]/60 bg-[#FFF8E1] p-4 dark:border-[#F2B632]/30 dark:bg-[#F2B632]/10 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#F2B632]/20 text-[#7A5600] dark:text-[#F2B632]">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-[#12343B] dark:text-[#EEF3F4]">Transactions need attention</p>
              <p className="mt-1 text-sm text-[#5C4A12] dark:text-[#D9C48A]">Pending or failed in the last 24 hours.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="rounded-lg bg-white/70 px-3 py-2 text-sm font-semibold text-[#5C4A12] dark:bg-black/10 dark:text-[#D9C48A]">{pending} pending</span>
            <span className="rounded-lg bg-white/70 px-3 py-2 text-sm font-semibold text-[#5C4A12] dark:bg-black/10 dark:text-[#D9C48A]">{failed} failed</span>
            <Link
              href="/admin/transactions/list"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#12343B] px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#0C2429] focus-visible:ring-2 focus-visible:ring-[#12343B] focus-visible:ring-offset-2 dark:bg-[#F2B632] dark:text-[#12343B] dark:hover:bg-[#E5A720]"
            >
              Review <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      <StatCards data={data} />

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <RevenueByService total={data.monthRevenue} byService={data.revenueByService} />
        <RecentActivity transactions={data.recent} />
      </div>

      <AdminQuickLinks permissions={[...permissions]} />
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