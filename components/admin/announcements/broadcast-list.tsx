"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarClock, ChevronDown, Megaphone, Plus, Repeat } from "lucide-react";
import { btnGhost, btnPrimary } from "@/components/admin/modal";
import { AUDIENCES, CHANNELS, type BroadcastRecord, type Channel } from "@/lib/admin/announcements";
import { groupBroadcasts, matchesFilter, type BroadcastFilter, type BroadcastGroup } from "@/lib/admin/broadcast-groups";
import type { RecurrenceUnit } from "@/lib/broadcast-recurrence";
import { formatNumber, formatWhen } from "@/lib/format";

const STATUS_LABEL = {
  sending: "Sending",
  scheduled: "Scheduled",
  sent: "Sent",
  failed: "Failed",
  cancelled: "Cancelled",
} as const;
const STATUS_CHIP: Record<BroadcastRecord["status"], string> = {
  sending: "bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300",
  scheduled: "bg-blue-100 text-blue-800 dark:bg-blue-400/10 dark:text-blue-300",
  sent: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300",
  failed: "bg-red-100 text-red-800 dark:bg-red-400/10 dark:text-red-300",
  cancelled: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-[#9FB3B7]",
};
const STATUS_ACCENT: Record<BroadcastRecord["status"], string> = {
  sending: "border-l-amber-400",
  scheduled: "border-l-blue-400",
  sent: "border-l-emerald-500",
  failed: "border-l-red-500",
  cancelled: "border-l-gray-300 dark:border-l-white/20",
};
const FILTERS: { id: BroadcastFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "scheduled", label: "Upcoming" },
  { id: "recurring", label: "Recurring" },
  { id: "sent", label: "Sent" },
  { id: "failed", label: "Failed" },
];

const channelLabel = (id: Channel) => CHANNELS.find((channel) => channel.id === id)?.label ?? id;
const everyLabel = (count: number, unit: RecurrenceUnit) =>
  count === 1 ? unit.slice(0, -1) : `${count} ${unit}`;
const audienceLabel = (item: BroadcastRecord) =>
  item.audience === "package"
    ? `${item.packageName ?? "Package"} customers`
    : AUDIENCES.find((audience) => audience.id === item.audience)?.label;
const muted = "text-gray-600 dark:text-[#9FB3B7]";

function ChannelChips({ channels, results }: { channels: Channel[]; results: BroadcastGroup["totals"] }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {channels.map((channel) => {
        const result = results[channel];
        return (
          <span key={channel} className="rounded-md bg-gray-100 px-2 py-1 dark:bg-white/10">
            {channelLabel(channel)}: {formatNumber(result?.sent ?? 0)} sent
            {result && result.failed > 0 && <span className="text-[#C8432B]">, {formatNumber(result.failed)} failed</span>}
            {result && (result.pending ?? 0) > 0 && `, ${formatNumber(result.pending)} pending`}
            {result && result.skipped > 0 && `, ${formatNumber(result.skipped)} skipped`}
          </span>
        );
      })}
    </div>
  );
}

function GroupCard({
  group,
  busy,
  onStop,
}: {
  group: BroadcastGroup;
  busy: boolean;
  onStop: (id: string) => void;
}) {
  const { head, next, runs, recurring } = group;
  const sending = runs.find((run) => run.status === "sending");
  const progress = sending && sending.total > 0
    ? Math.min(100, (sending.processed / sending.total) * 100)
    : 0;

  return (
    <li className={`rounded-2xl border border-l-4 border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5 ${STATUS_ACCENT[group.status]}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 truncate font-semibold">{head.title}</h3>
            {recurring && head.recurrenceInterval && head.recurrenceUnit && (
              <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2 py-0.5 text-xs font-medium dark:border-white/15">
                <Repeat className="size-3" aria-hidden="true" />
                Every {everyLabel(head.recurrenceInterval, head.recurrenceUnit)}
              </span>
            )}
          </div>
          <p className={`mt-1 line-clamp-2 text-sm ${muted}`}>{head.body}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_CHIP[group.status]}`}>
          {STATUS_LABEL[group.status]}
          {sending && ` ${formatNumber(sending.processed)}/${formatNumber(sending.total)}`}
        </span>
      </div>

      {sending && (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
        >
          <div className="h-full rounded-full bg-amber-400 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
        </div>
      )}

      <dl className={`mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3 ${muted}`}>
        <div>
          <dt className="text-xs uppercase tracking-wide">Audience</dt>
          <dd className="mt-0.5 text-[#12343B] dark:text-[#EEF3F4]">{audienceLabel(head)} · {formatNumber(head.total)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide">{next ? "Next send" : recurring ? "Last send" : "Sent"}</dt>
          <dd className="mt-0.5 text-[#12343B] dark:text-[#EEF3F4]">
            {formatWhen(next?.scheduledAt ?? runs[0]?.finishedAt ?? head.createdAt)}
          </dd>
        </div>
        {recurring && (
          <div>
            <dt className="text-xs uppercase tracking-wide">Progress</dt>
            <dd className="mt-0.5 text-[#12343B] dark:text-[#EEF3F4]">
              {group.sentCount}{head.maxOccurrences ? ` of ${head.maxOccurrences}` : ""} sent
              {!head.maxOccurrences && !head.recurrenceEndsAt && group.active && " · until stopped"}
              {head.recurrenceEndsAt && ` · ends ${formatWhen(head.recurrenceEndsAt)}`}
            </dd>
          </div>
        )}
      </dl>

      {runs.length > 0 && (
        <div className="mt-4">
          <ChannelChips channels={head.channels} results={group.totals} />
        </div>
      )}

      {(group.active && next) || (recurring && runs.length > 0) ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-white/10">
          {recurring && runs.length > 0 ? (
            <details className="group min-w-0 flex-1">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632]">
                Run history ({runs.length})
                <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-200 text-sm dark:divide-white/10 dark:border-white/10">
                {runs.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span>
                      <span className="font-medium">Send {run.occurrenceNumber ?? "-"}</span>
                      <span className={muted}> · {formatWhen(run.scheduledAt ?? run.createdAt)} · {formatNumber(run.total)} recipients</span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP[run.status]}`}>
                      {STATUS_LABEL[run.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : <span />}
          {group.active && next && (
            <button type="button" className={`${btnGhost} h-9 px-3 text-xs`} disabled={busy} onClick={() => onStop(next.id)}>
              Stop recurrence
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function BroadcastList({
  history,
  busy,
  onStop,
}: {
  history: BroadcastRecord[];
  busy: boolean;
  onStop: (id: string) => void;
}) {
  const [filter, setFilter] = useState<BroadcastFilter>("all");
  const groups = useMemo(() => groupBroadcasts(history), [history]);
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((item) => [
      item.id,
      groups.filter((group) => matchesFilter(group, item.id)).length,
    ])) as Record<BroadcastFilter, number>,
    [groups],
  );
  const visible = groups.filter((group) => matchesFilter(group, filter));

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filter broadcasts"
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1 no-scrollbar dark:border-white/10 dark:bg-white/5"
        >
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632] ${
                filter === item.id
                  ? "bg-[#12343B] text-white"
                  : `${muted} hover:bg-gray-100 dark:hover:bg-white/10`
              }`}
            >
              {item.label} <span className="tabular-nums opacity-70">{counts[item.id]}</span>
            </button>
          ))}
        </div>
        <Link href="/admin/announcements/broadcast/new" className={`${btnPrimary} inline-flex items-center justify-center gap-2`}>
          <Plus className="size-4" aria-hidden="true" />
          New broadcast
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-dashed border-gray-300 p-10 text-center dark:border-white/15">
          <div>
            {filter === "scheduled"
              ? <CalendarClock className="mx-auto size-8 text-gray-400" aria-hidden="true" />
              : <Megaphone className="mx-auto size-8 text-gray-400" aria-hidden="true" />}
            <p className="mt-3 font-medium">{groups.length === 0 ? "No broadcasts yet" : "Nothing matches this filter"}</p>
            <p className={`mt-1 text-sm ${muted}`}>
              {groups.length === 0 ? "Messages you send or schedule will show up here." : "Try another tab."}
            </p>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((group) => (
            <GroupCard key={group.key} group={group} busy={busy} onStop={onStop} />
          ))}
        </ul>
      )}
    </section>
  );
}
