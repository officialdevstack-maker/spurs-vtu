"use client";

import Link from "next/link";
import { useState } from "react";
import { formatNumber } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";
import { OVERVIEW_RANGES, type OverviewRange } from "@/lib/admin/overview-range";

type DailyPoint = { day: string; count: number };
type PlatformPoint = { day: string; platform: keyof typeof PLATFORM_LABELS; count: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PLATFORM_LABELS = { app: "App", api: "API", bot: "Bot", web: "Web", admin: "Admin gift" } as const;
const PLATFORMS = ["app", "api", "bot", "web", "admin"] as const;
const RANGE_LABELS: Record<OverviewRange, string> = { 7: "7 days", 30: "30 days", 90: "90 days" };

function dayLabel(day: string) {
  const month = Number(day.slice(5, 7));
  return `${Number(day.slice(8, 10))} ${MONTHS[month - 1]}`;
}

function DailyTrendChart({
  title,
  points,
  color,
  range,
}: {
  title: string;
  points: DailyPoint[];
  color: string;
  range: OverviewRange;
}) {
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
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">{title}</h3>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Daily totals for the last {range} days</p>
      </figcaption>

      <div
        role="img"
        aria-label={`${title}: ${formatNumber(total)} total over the last ${range} days${peak ? `, peak ${formatNumber(peak.count)} on ${dayLabel(peak.day)}` : ""}`}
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
      {title === "Transactions" && (
        <Link
          href={`/admin/transactions/list?direction=debit&days=${range}`}
          className="mt-3 inline-flex text-sm font-semibold text-[#1E8E4F] underline-offset-4 hover:underline dark:text-[#4CC38A]"
        >
          View these transactions
        </Link>
      )}
    </figure>
  );
}

export function OverviewCharts({
  data,
}: {
  data: Pick<AdminOverview, "transactionsByDay" | "usersByDay" | "transactionsByPlatformByDay">;
}) {
  const [range, setRange] = useState<OverviewRange>(30);
  const transactions = data.transactionsByDay.slice(-range);
  const users = data.usersByDay.slice(-range);
  const rangeStart = transactions[0]?.day;
  const platformPoints: PlatformPoint[] = data.transactionsByPlatformByDay;
  const transactionsByPlatform = PLATFORMS.map((platform) => ({
    platform,
    count: platformPoints.reduce(
      (total, point) => total + (point.platform === platform && (!rangeStart || point.day >= rangeStart) ? point.count : 0),
      0,
    ),
  }));
  const maxPlatformCount = Math.max(1, ...transactionsByPlatform.map((item) => item.count));

  return (
    <section aria-labelledby="activity-charts-heading" className="min-w-0 space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2
          id="activity-charts-heading"
          className="font-[family-name:var(--font-display)] text-xl font-bold"
        >
          Activity
        </h2>
        <nav aria-label="Activity chart date range">
          <ul className="flex w-fit rounded-xl border border-gray-200 bg-white p-1 dark:border-white/10 dark:bg-white/5">
            {OVERVIEW_RANGES.map((days) => (
              <li key={days}>
                <button
                  type="button"
                  aria-pressed={range === days}
                  onClick={() => setRange(days)}
                  className={`block rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632] ${
                    range === days
                      ? "bg-[#12343B] text-white"
                      : "text-gray-600 hover:bg-gray-100 dark:text-[#9FB3B7] dark:hover:bg-white/10"
                  }`}
                >
                  {RANGE_LABELS[days]}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <DailyTrendChart title="Transactions" points={transactions} color="#1E8E4F" range={range} />
        <DailyTrendChart title="New users" points={users} color="#F2B632" range={range} />
        <figure
          aria-labelledby="transactions-by-platform"
          className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6 lg:col-span-2"
        >
          <figcaption>
            <h3 id="transactions-by-platform" className="font-[family-name:var(--font-display)] text-lg font-bold">
              Transactions by platform
            </h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Purchases in the last {range} days</p>
          </figcaption>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {transactionsByPlatform.map(({ platform, count }) => (
              <li key={platform}>
                <Link
                  href={`/admin/transactions/list?direction=debit&platform=${platform}&days=${range}`}
                  aria-label={`View ${formatNumber(count)} ${PLATFORM_LABELS[platform]} platform transactions`}
                  className="group grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl p-2 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:hover:bg-white/5 dark:focus-visible:ring-[#F2B632]"
                >
                  <span className="text-sm font-medium">{PLATFORM_LABELS[platform]}</span>
                  <span
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
                  >
                    <span
                      className="block h-full rounded-full bg-[#1E8E4F] dark:bg-[#4CC38A]"
                      style={{ width: `${(count / maxPlatformCount) * 100}%` }}
                    />
                  </span>
                  <span className="min-w-10 text-right text-sm font-semibold tabular-nums">{formatNumber(count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  );
}
