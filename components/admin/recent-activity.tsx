import Link from "next/link";
import { MessageSquareText, Receipt, Smartphone, Tv, Wallet, Wifi, Zap, type LucideIcon } from "lucide-react";
import { formatNaira, formatWhen } from "@/lib/format";
import type { TxService, TxStatus } from "@/lib/dashboard-data";
import type { AdminTransaction } from "@/lib/admin/overview-data";

const ICONS: Record<TxService, LucideIcon> = {
  airtime: Smartphone,
  data: Wifi,
  cable: Tv,
  electricity: Zap,
  sms: MessageSquareText,
  wallet: Wallet,
};

const STATUS: Record<TxStatus, { label: string; dot: string; text: string }> = {
  success: { label: "Successful", dot: "bg-[#1E8E4F] dark:bg-[#4CC38A]", text: "text-[#14693A] dark:text-[#4CC38A]" },
  pending: { label: "Pending", dot: "bg-[#F2B632]", text: "text-[#7A5600] dark:text-[#F2B632]" },
  failed: { label: "Failed", dot: "bg-[#C8432B] dark:bg-[#F2917E]", text: "text-[#A43A27] dark:text-[#F2917E]" },
};

export function RecentActivity({ transactions }: { transactions: AdminTransaction[] }) {
  const now = new Date();

  return (
    <section
      aria-labelledby="recent-activity"
      className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6"
    >
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id="recent-activity" className="font-[family-name:var(--font-display)] text-xl font-bold">
          Latest transactions
        </h2>
        <Link
          href="/admin/transactions/list"
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-[#12343B] outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:text-[#F2B632] dark:hover:bg-white/10 dark:focus-visible:ring-[#F2B632]"
        >
          View all <span aria-hidden="true">→</span>
        </Link>
      </header>

      {transactions.length === 0 ? (
        <div className="mt-2 grid min-h-56 place-items-center rounded-xl border border-dashed border-gray-300 p-8 text-center dark:border-white/15">
          <div>
            <Receipt className="mx-auto size-8 text-gray-400" aria-hidden="true" />
            <p className="mt-3 font-medium">No transactions yet</p>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Purchases from all users will show up here.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-white/10">
          {transactions.map((tx) => {
            const Icon = ICONS[tx.service];
            const status = STATUS[tx.status];
            const credit = tx.direction === "credit";
            return (
              <li key={tx.id} className="flex min-w-0 items-center gap-3 py-4 sm:gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-100 text-[#12343B] dark:bg-white/10 dark:text-[#EEF3F4]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{tx.title}</p>
                  <p className="truncate text-sm text-gray-600 dark:text-[#9FB3B7]">
                    @{tx.username}, {formatWhen(tx.at, now)}
                  </p>
                </div>

                <div className="min-w-0 shrink-0 text-right">
                  <p className={`font-semibold tabular-nums ${credit ? "text-[#1E8E4F] dark:text-[#4CC38A]" : ""}`}>
                    {credit ? "+" : ""}
                    {formatNaira(tx.amount)}
                  </p>
                  <p className={`mt-1 inline-flex items-center gap-1.5 text-xs font-semibold ${status.text}`}>
                    <span aria-hidden="true" className={`size-1.5 rounded-full ${status.dot}`} />
                    {status.label}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
