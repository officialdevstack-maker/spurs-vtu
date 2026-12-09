import { formatNaira, formatNumber } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";
import type { OverviewPulse } from "@/lib/admin/overview-pulse";
import { DeltaBadge } from "@/components/admin/delta-badge";

export function StatCards({ data, pulse }: { data: AdminOverview; pulse: OverviewPulse }) {
  const { today } = data;
  const hasOrders = today.transactions > 0;
  const rate = Math.round(today.successRate * 1000) / 10;
  return (
    <section aria-labelledby="sales-today" className="min-w-0 p-6 sm:p-8">
      <h2 id="sales-today" className="text-sm font-medium text-white/70">
        Sales today
      </h2>
      <p className="mt-2 truncate font-[family-name:var(--font-display)] text-4xl font-bold tabular-nums tracking-tight sm:text-5xl xl:text-6xl">
        {formatNaira(today.revenue)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <DeltaBadge compared={pulse.revenue} versus="vs this time yesterday" onDark />
        <span className="text-sm text-white/60">Successful purchases only</span>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-white/15 pt-6">
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Wallet deposits in</dt>
          <dd className="mt-1 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {formatNaira(today.walletDeposits)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Sales out</dt>
          <dd className="mt-1 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {formatNaira(today.revenue)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Gross profit</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {pulse.grossProfitToday === null ? "Unavailable" : formatNaira(pulse.grossProfitToday)}
          </dd>
          {pulse.grossProfitUnknownRows > 0 && (
            <dd className="mt-1 text-xs text-white/60">
              Excludes {formatNumber(pulse.grossProfitUnknownRows)} {pulse.grossProfitUnknownRows === 1 ? "sale" : "sales"} with no cost recorded
            </dd>
          )}
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Transactions</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {formatNumber(today.transactions)}
          </dd>
          <dd className="mt-1">
            <DeltaBadge compared={pulse.transactions} versus="vs yesterday" onDark />
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Data sold</dt>
          <dd className="mt-1 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {formatNumber(today.dataVolumeGb)} GB
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-white/60">Month to date</dt>
          <dd className="mt-1 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {formatNaira(pulse.month.current)}
          </dd>
          <dd className="mt-1">
            <DeltaBadge compared={pulse.month} versus="vs last month" onDark />
          </dd>
        </div>

        <div className="col-span-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-white/60">Success rate</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {hasOrders ? `${rate.toFixed(1)}% of settled orders` : "No purchases yet today"}
            </dd>
          </div>
          <div
            role="meter"
            aria-label="Success rate today"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={hasOrders ? Math.round(rate) : 0}
            className="mt-3 h-2 overflow-hidden rounded-full bg-white/15"
          >
            <div
              className="h-full rounded-full bg-[#4CC38A] transition-[width] duration-700 motion-reduce:transition-none"
              style={{ width: `${hasOrders ? Math.min(100, rate) : 0}%` }}
            />
          </div>
        </div>
      </dl>
    </section>
  );
}

type Position = { label: string; value: string; note: string };

export function PositionStrip({ data }: { data: AdminOverview }) {
  const float = data.walletFloat;
  const provider = data.providerBalance?.total ?? null;
  const coverage = float !== null && provider !== null && float > 0 ? provider / float : null;
  const items: Position[] = [
    {
      label: "Wallet float",
      value: float === null ? "Unavailable" : formatNaira(float),
      note: float === null ? "VTU wallet total is unavailable" : "Owed to customers across VTU wallets",
    },
    ...(data.providerBalance
      ? [
          {
            label: "Total provider balance",
            value: data.providerBalance.total === null ? "Unavailable" : formatNaira(data.providerBalance.total),
            note:
              data.providerBalance.providersWithBalance === 0
                ? "No provider balances recorded yet"
                : `Latest balances across ${formatNumber(data.providerBalance.providersWithBalance)} providers`,
          },
          {
            label: "Provider cover",
            value: coverage === null ? "Unavailable" : `${coverage.toFixed(1)}x`,
            note:
              coverage === null
                ? "Needs wallet float and provider balances"
                : coverage < 1
                  ? "Provider funds are below what customers hold"
                  : "Provider funds relative to wallet float",
          },
        ]
      : []),
    {
      label: "Customers",
      value: formatNumber(data.users.total),
      note: `+${formatNumber(data.users.newThisWeek)} this week`,
    },
  ];
  const columns = items.length >= 4 ? "sm:grid-cols-2 lg:grid-cols-4" : items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";

  return (
    <section
      aria-label="Balances and customers"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/5"
    >
      <dl className={`grid divide-y divide-gray-100 dark:divide-white/10 sm:divide-y-0 sm:divide-x ${columns}`}>
        {items.map(({ label, value, note }) => (
          <div key={label} className="min-w-0 p-5 sm:p-6">
            <dt className="text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">{label}</dt>
            <dd className="mt-2 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">{value}</dd>
            <dd className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
