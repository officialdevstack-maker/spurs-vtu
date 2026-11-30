import { formatNaira, monthName } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";

const SEGMENT_COLORS = ["#F2B632", "#4CC38A", "#8DAAFF", "#C7AEF4", "#F5A98D", "#9FB3B7"];

export function RevenueByService({ total, byService }: { total: number; byService: AdminOverview["revenueByService"] }) {
  const sorted = [...byService].sort((a, b) => b.amount - a.amount);
  const hasSales = total > 0 && sorted.length > 0;

  return (
    <section
      aria-labelledby="revenue-by-service"
      className="min-w-0 border-t border-white/10 bg-black/15 p-6 sm:p-8 lg:border-l lg:border-t-0"
    >
      <h2 id="revenue-by-service" className="text-sm font-medium text-white/70">
        Sales in {monthName()}
      </h2>
      <p className="mt-2 truncate font-[family-name:var(--font-display)] text-3xl font-bold tabular-nums tracking-tight">
        {formatNaira(total)}
      </p>

      {!hasSales ? (
        <p className="mt-8 border-t border-white/15 pt-6 text-sm text-white/60">No sales recorded this month yet.</p>
      ) : (
        <>
          <div aria-hidden="true" className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full">
            {sorted.map((item, index) => (
              <div
                key={item.label}
                className="h-full min-w-1 transition-[width] duration-700 motion-reduce:transition-none"
                style={{
                  width: `${(item.amount / total) * 100}%`,
                  backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                }}
              />
            ))}
          </div>

          <ul className="mt-6 divide-y divide-white/10 border-t border-white/15">
            {sorted.map((item, index) => (
              <li key={item.label} className="flex min-w-0 items-center gap-3 py-3">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}
                />
                <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{formatNaira(item.amount)}</span>
                <span className="w-12 shrink-0 text-right text-sm tabular-nums text-white/60">
                  {Math.round((item.amount / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
