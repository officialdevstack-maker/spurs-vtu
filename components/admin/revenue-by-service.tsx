import { ChartNoAxesCombined } from "lucide-react";
import { formatNaira, monthName } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";

export function RevenueByService({ total, byService }: { total: number; byService: AdminOverview["revenueByService"] }) {
  const max = Math.max(1, ...byService.map((s) => s.amount));
  const sorted = [...byService].sort((a, b) => b.amount - a.amount);

  return (
    <section aria-labelledby="revenue-by-service" className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-gray-500 dark:text-[#9FB3B7]">Revenue overview</p>
          <h2 id="revenue-by-service" className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold">
            This month
          </h2>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#FFF3D1] text-[#7A5600] dark:bg-[#F2B632]/15 dark:text-[#F2B632]">
          <ChartNoAxesCombined className="size-5" aria-hidden="true" />
        </span>
      </header>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-b border-gray-100 pb-5 dark:border-white/10">
        <div>
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">Successful sales in {monthName()}</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold tabular-nums">{formatNaira(total)}</p>
        </div>
        <span className="rounded-full bg-[#E6F4EC] px-2.5 py-1 text-xs font-semibold text-[#14693A] dark:bg-[#4CC38A]/15 dark:text-[#4CC38A]">
          By service
        </span>
      </div>

      {sorted.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600 dark:text-[#9FB3B7]">No sales recorded this month yet.</p>
      ) : (
        <ul className="mt-5 space-y-5">
          {sorted.map((item, i) => (
            <li key={item.label} className="space-y-2">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span className="min-w-0 truncate text-sm font-medium">{item.label}</span>
                <span className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatNaira(item.amount)}</span>
              </div>
              <div
                role="progressbar"
                aria-label={`${item.label} share of monthly revenue`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={total > 0 ? Math.round((item.amount / total) * 100) : 0}
                className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${i === 0 ? "bg-[#F2B632]" : "bg-[#12343B] dark:bg-[#9FB3B7]"}`}
                  style={{ width: `${Math.min(100, (item.amount / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
