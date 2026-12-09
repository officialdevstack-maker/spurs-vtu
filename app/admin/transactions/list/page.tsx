import type { Metadata } from "next";
import { connection } from "next/server";
import { requirePermission } from "@/lib/admin/auth";
import { HistoryFilters, HistoryList, HistoryPagination } from "@/components/transactions/history-list";
import { listAdminTransactions } from "@/lib/db/transactions";
import { HISTORY_PAGE_SIZE, parseAdminHistoryParams, type HistoryParams } from "@/lib/transactions-history";
import { formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Transaction history | Spur VTU" };

const PATH = "/admin/transactions/list";

export default async function TransactionHistoryPage({ searchParams }: { searchParams: Promise<HistoryParams> }) {
  await connection();
  await requirePermission("transactions.view");
  const query = parseAdminHistoryParams(await searchParams);
  const { items, total, page, summary } = await listAdminTransactions({ ...query, pageSize: HISTORY_PAGE_SIZE });
  const filtered =
    !!query.query ||
    query.status !== "all" ||
    query.service !== "all" ||
    query.platform !== "all" ||
    query.direction !== "all" ||
    query.days !== "all";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">History</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Review transactions across customer accounts. Deposits that need manual review remain pending and are flagged here.
        </p>
      </header>

      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
          <dt className="text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">Wallet deposits in</dt>
          <dd className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold tabular-nums">
            {formatNaira(summary.walletIn)}
          </dd>
          <dd className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Successful wallet credits for this view</dd>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
          <dt className="text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">Sales out</dt>
          <dd className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold tabular-nums">
            {formatNaira(summary.salesOut)}
          </dd>
          <dd className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Successful purchases for this view</dd>
        </div>
      </dl>

      <HistoryFilters basePath={PATH} query={query} admin />
      <HistoryList items={items} admin filtered={filtered} />
      <HistoryPagination basePath={PATH} query={{ ...query, page }} page={page} total={total} />
    </div>
  );
}
