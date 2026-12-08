import { formatNumber } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";

type DailyPoint = { day: string; count: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PLATFORM_LABELS = { app: "App", api: "API", bot: "Bot", web: "Web" } as const;

function dayLabel(day: string) {
  const month = Number(day.slice(5, 7));
  return `${Number(day.slice(8, 10))} ${MONTHS[month - 1]}`;
}

function DailyTrendChart({ title, points, color }: { title: string; points: DailyPoint[]; color: string }) {
  const max = Math.max(3, ...points.map((point) => point.count));
  const lastIndex = Math.max(1, points.length - 1);
  const xs = points.map((_, index) => (index / lastIndex) * 100);
  const ys = points.map((point) => 100 - (point.count / max) * 100);
  const line = points.map((_, index) => `${xs[index]},${ys[index]}`).join(" ");
  const area =
    points.length > 0
      ? `M 0 100 L ${points.map((_, index) => `${xs[index]} ${ys[index]}`).join(" L ")} L ${xs[xs.length - 1]} 100 Z`
      : "";
  const ticks = Array.from({ length: 4 }, (_, index) => ({
    value: Math.round((max * index) / 3),
    bottom: (index / 3) * 100,
  }));
  const total = points.reduce((sum, point) => sum + point.count, 0);
  const peak = points.reduce<DailyPoint | null>(
    (best, point) => (!best || point.count > best.count ? point : best),
    null,
  );
  const first = points[0];
  const middle = points[Math.floor((points.length - 1) / 2)];
  const last = points[points.length - 1];
  const lastX = xs[xs.length - 1];
  const lastY = ys[ys.length - 1];
  const headingId = `chart-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <figure
      aria-labelledby={headingId}
      className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6"
    >
      <figcaption id={headingId}>
        <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">{title}</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Daily totals for the last 30 days</p>
      </figcaption>

      <div
        role="img"
        aria-label={`${title}: ${formatNumber(total)} total over the last 30 days${peak ? `, peak ${formatNumber(peak.count)} on ${dayLabel(peak.day)}` : ""}`}
        className="mt-5 text-gray-500 dark:text-[#9FB3B7]"
      >
        <div className="relative ml-10 h-44">
          {ticks.map(({ value, bottom }) => (
            <div key={`${value}-${bottom}`} aria-hidden="true" className="absolute inset-x-0" style={{ bottom: `${bottom}%` }}>
              <div className="border-t border-gray-200 dark:border-white/10" />
              <span className="absolute -left-2 -translate-x-full -translate-y-1/2 text-[11px] tabular-nums">
                {formatNumber(value)}
              </span>
            </div>
          ))}

          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {area && <path d={area} fill={color} fillOpacity="0.12" />}
            {line && (
              <polyline
                points={line}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {points.length > 0 && (
            <span
              aria-hidden="true"
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${lastX}%`, top: `${lastY}%`, backgroundColor: color }}
            />
          )}
        </div>

        {first && middle && last && (
          <div aria-hidden="true" className="ml-10 mt-2 flex justify-between text-[11px]">
            <span>{dayLabel(first.day)}</span>
            <span>{dayLabel(middle.day)}</span>
            <span>{dayLabel(last.day)}</span>
          </div>
        )}
      </div>

      <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
        {formatNumber(total)} total
        {peak ? `, peak ${formatNumber(peak.count)} on ${dayLabel(peak.day)}` : ""}
      </p>
    </figure>
  );
}

export function OverviewCharts({
  data,
}: {
  data: Pick<AdminOverview, "transactionsByDay" | "usersByDay" | "transactionsByPlatform">;
}) {
  const maxPlatformCount = Math.max(1, ...data.transactionsByPlatform.map((item) => item.count));

  return (
    <section aria-label="Activity charts" className="grid min-w-0 gap-6 lg:grid-cols-2">
      <DailyTrendChart title="Transactions" points={data.transactionsByDay} color="#1E8E4F" />
      <DailyTrendChart title="New users" points={data.usersByDay} color="#F2B632" />
      <figure
        aria-labelledby="transactions-by-platform"
        className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6 lg:col-span-2"
      >
        <figcaption>
          <h2 id="transactions-by-platform" className="font-[family-name:var(--font-display)] text-lg font-bold">
            Transactions by platform
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Purchases in the last 30 days</p>
        </figcaption>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2">
          {data.transactionsByPlatform.map(({ platform, count }) => (
            <li key={platform} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3">
              <span className="text-sm font-medium">{PLATFORM_LABELS[platform]}</span>
              <span
                role="meter"
                aria-label={`${PLATFORM_LABELS[platform]} transactions`}
                aria-valuemin={0}
                aria-valuemax={maxPlatformCount}
                aria-valuenow={count}
                className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
              >
                <span
                  className="block h-full rounded-full bg-[#1E8E4F] dark:bg-[#4CC38A]"
                  style={{ width: `${(count / maxPlatformCount) * 100}%` }}
                />
              </span>
              <span className="min-w-10 text-right text-sm font-semibold tabular-nums">{formatNumber(count)}</span>
            </li>
          ))}
        </ul>
      </figure>
    </section>
  );
}
