import { formatNumber } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";

type DailyPoint = { day: string; count: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PLATFORM_LABELS = { app: "App", api: "API", bot: "Bot", web: "Web" } as const;
const CHART = { width: 640, height: 220, left: 44, right: 12, top: 12, bottom: 176 };

function dayLabel(day: string) {
  const month = Number(day.slice(5, 7));
  return `${Number(day.slice(8, 10))} ${MONTHS[month - 1]}`;
}

function DailyTrendChart({ title, points, color }: { title: string; points: DailyPoint[]; color: string }) {
  const max = Math.max(3, ...points.map((point) => point.count));
  const plotWidth = CHART.width - CHART.left - CHART.right;
  const plotHeight = CHART.bottom - CHART.top;
  const coordinates = points.map((point, index) => ({
    x: CHART.left + (index / Math.max(1, points.length - 1)) * plotWidth,
    y: CHART.bottom - (point.count / max) * plotHeight,
  }));
  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
  const area =
    coordinates.length > 0
      ? `M ${coordinates[0].x} ${CHART.bottom} L ${coordinates.map(({ x, y }) => `${x} ${y}`).join(" L ")} L ${coordinates[coordinates.length - 1].x} ${CHART.bottom} Z`
      : "";
  const ticks = Array.from({ length: 4 }, (_, index) => ({
    value: Math.round((max * index) / 3),
    y: CHART.bottom - (plotHeight * index) / 3,
  }));
  const labelIndexes = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const total = points.reduce((sum, point) => sum + point.count, 0);
  const peak = points.reduce<DailyPoint | null>(
    (best, point) => (!best || point.count > best.count ? point : best),
    null,
  );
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

      <svg
        role="img"
        aria-label={`${title}: ${formatNumber(total)} total over the last 30 days${peak ? `, peak ${formatNumber(peak.count)} on ${dayLabel(peak.day)}` : ""}`}
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        preserveAspectRatio="none"
        className="mt-5 h-52 w-full overflow-visible text-gray-500 dark:text-[#9FB3B7]"
      >
        {ticks.map(({ value, y }) => (
          <g key={`${value}-${y}`}>
            <line
              x1={CHART.left}
              x2={CHART.width - CHART.right}
              y1={y}
              y2={y}
              className="stroke-gray-200 dark:stroke-white/10"
            />
            <text x={CHART.left - 8} y={y + 4} textAnchor="end" className="fill-current text-[11px]">
              {formatNumber(value)}
            </text>
          </g>
        ))}
        {area && <path d={area} fill={color} fillOpacity="0.12" />}
        {line && <polyline points={line} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        {coordinates.length > 0 && (
          <circle
            cx={coordinates[coordinates.length - 1].x}
            cy={coordinates[coordinates.length - 1].y}
            r="4"
            fill={color}
          />
        )}
        {labelIndexes.map((index) => {
          const point = points[index];
          const coordinate = coordinates[index];
          if (!point || !coordinate) return null;
          return (
            <text
              key={`${point.day}-${index}`}
              x={coordinate.x}
              y={CHART.height - 4}
              textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
              className="fill-current text-[11px]"
            >
              {dayLabel(point.day)}
            </text>
          );
        })}
      </svg>

      <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
        {formatNumber(total)} total
        {peak ? ` · Peak ${formatNumber(peak.count)} on ${dayLabel(peak.day)}` : ""}
      </p>
    </figure>
  );
}

export function OverviewCharts({ data }: { data: Pick<AdminOverview, "transactionsByDay" | "usersByDay" | "transactionsByPlatform"> }) {
  const maxPlatformCount = Math.max(1, ...data.transactionsByPlatform.map((item) => item.count));

  return (
    <section aria-label="Activity charts" className="grid min-w-0 gap-6 lg:grid-cols-2">
      <DailyTrendChart title="Transactions" points={data.transactionsByDay} color="#1E8E4F" />
      <DailyTrendChart title="New users" points={data.usersByDay} color="#F2B632" />
      <figure
        aria-labelledby="transactions-by-platform"
        className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6"
      >
        <figcaption>
          <h2 id="transactions-by-platform" className="font-[family-name:var(--font-display)] text-lg font-bold">
            Transactions by platform
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Purchases in the last 30 days</p>
        </figcaption>
        <ul className="mt-6 space-y-5">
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
