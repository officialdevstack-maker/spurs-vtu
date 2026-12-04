"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { previewAudience, sendBroadcast, stopRecurringBroadcast, type BroadcastInput } from "@/app/admin/announcements/broadcast/actions";
import { Modal, btnGhost, btnPrimary } from "@/components/admin/modal";
import {
  AUDIENCES, CHANNELS, SMS_LIMIT, type Audience, type BroadcastRecord, type Channel, type ChannelAvailability,
} from "@/lib/admin/announcements";
import type { RecurrenceUnit } from "@/lib/broadcast-recurrence";
import { formatNumber, formatWhen } from "@/lib/format";

const input =
  "w-full rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B]";
const STATUS_STYLE: Record<BroadcastRecord["status"], string> = {
  sending: "bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300",
  scheduled: "bg-blue-100 text-blue-800 dark:bg-blue-400/10 dark:text-blue-300",
  sent: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300",
  failed: "bg-red-100 text-red-800 dark:bg-red-400/10 dark:text-red-300",
  cancelled: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-[#9FB3B7]",
};
const STATUS_LABEL = { sending: "Sending", scheduled: "Scheduled", sent: "Sent", failed: "Failed", cancelled: "Cancelled" } as const;
const channelLabel = (id: Channel) => CHANNELS.find((c) => c.id === id)?.label ?? id;
const intervalLabel = (count: number, unit: RecurrenceUnit) =>
  count === 1 ? unit.slice(0, -1) : `${count} ${unit}`;

type Frequency = "none" | "daily" | "weekly" | "monthly" | "custom";
type Confirmation = {
  count: number;
  scheduledAt: string | null;
  recurrence: BroadcastInput["recurrence"];
  recurrenceLabel: string | null;
};

export function BroadcastManager({
  history,
  availability,
  packages,
  mode,
}: {
  history: BroadcastRecord[];
  availability?: ChannelAvailability;
  packages?: { id: string; name: string }[];
  mode: "list" | "new";
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("none");
  const [customInterval, setCustomInterval] = useState("2");
  const [customUnit, setCustomUnit] = useState<RecurrenceUnit>("weeks");
  const [repeatEnd, setRepeatEnd] = useState<"never" | "date" | "count">("never");
  const [repeatEndAt, setRepeatEndAt] = useState("");
  const [repeatCount, setRepeatCount] = useState("10");
  const [stopConfirm, setStopConfirm] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>(["system"]);
  const [audience, setAudience] = useState<Audience>("all");
  const [packageId, setPackageId] = useState(packages?.[0]?.id ?? "");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [pending, startTransition] = useTransition();
  const anySending = mode === "list" && history.some((item) => item.status === "sending");

  useEffect(() => {
    if (!anySending) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [anySending, router]);

  const toggle = (channel: Channel) =>
    setChannels((current) => (current.includes(channel) ? current.filter((c) => c !== channel) : [...current, channel]));

  function resetForm() {
    setTitle("");
    setBody("");
    setScheduleAt("");
    setFrequency("none");
    setCustomInterval("2");
    setCustomUnit("weeks");
    setRepeatEnd("never");
    setRepeatEndAt("");
    setRepeatCount("10");
    setChannels(["system"]);
    setAudience("all");
    setPackageId(packages?.[0]?.id ?? "");
    setError("");
    setConfirm(null);
  }

  function review(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!title.trim() || !body.trim()) return setError("Add a title and a message.");
    if (channels.length === 0) return setError("Choose at least one channel.");
    if (channels.includes("sms") && body.length > SMS_LIMIT) return setError(`SMS messages can be up to ${SMS_LIMIT} characters.`);
    const scheduledAt = scheduleAt ? new Date(scheduleAt) : null;
    if (scheduledAt && (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) {
      return setError("Choose a future date and time.");
    }
    let recurrence: BroadcastInput["recurrence"] = null;
    let recurrenceLabel: string | null = null;
    if (frequency !== "none") {
      if (!scheduledAt) return setError("Choose a scheduled time before setting a repeat.");
      const intervalCount = frequency === "custom" ? Number(customInterval) : 1;
      const intervalUnit: RecurrenceUnit = frequency === "custom"
        ? customUnit
        : frequency === "daily" ? "days" : frequency === "weekly" ? "weeks" : "months";
      if (!Number.isInteger(intervalCount) || intervalCount < 1 || intervalCount > 365) {
        return setError("Repeat interval must be between 1 and 365.");
      }
      const endsAt = repeatEnd === "date" && repeatEndAt ? new Date(repeatEndAt) : null;
      if (repeatEnd === "date" && (!endsAt || !Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= scheduledAt.getTime())) {
        return setError("Choose an end date after the first send.");
      }
      const requestedCount = Number(repeatCount);
      if (repeatEnd === "count" && (!Number.isInteger(requestedCount) || requestedCount < 2 || requestedCount > 1000)) {
        return setError("Choose between 2 and 1000 total sends.");
      }
      const maxOccurrences = repeatEnd === "count" ? requestedCount : null;
      recurrence = {
        intervalCount,
        intervalUnit,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        endsAt: endsAt?.toISOString() ?? null,
        maxOccurrences,
      };
      recurrenceLabel = `Every ${intervalLabel(intervalCount, intervalUnit)}`;
    }
    startTransition(async () => {
      const result = await previewAudience(audience, audience === "package" ? packageId : null);
      if (!result.ok) return setError(result.error);
      if (result.count === 0) return setError("No customers match that audience.");
      setConfirm({ count: result.count, scheduledAt: scheduledAt?.toISOString() ?? null, recurrence, recurrenceLabel });
    });
  }

  function send() {
    startTransition(async () => {
      const result = await sendBroadcast({
        title, body, channels, audience, packageId: audience === "package" ? packageId : null,
        scheduledAt: confirm?.scheduledAt,
        recurrence: confirm?.recurrence,
      });
      setConfirm(null);
      if (!result.ok) return setError(result.error);
      toast.success(
        confirm?.recurrence
          ? "Recurring broadcast scheduled."
          : confirm?.scheduledAt ? "Broadcast scheduled." : "Broadcast is sending.",
      );
      resetForm();
      router.push("/admin/announcements/broadcast");
    });
  }

  function stopRecurrence() {
    if (!stopConfirm) return;
    startTransition(async () => {
      const result = await stopRecurringBroadcast(stopConfirm);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setStopConfirm(null);
      toast.success("Recurring broadcast stopped.");
      router.refresh();
    });
  }

  const repeatDescription = (item: BroadcastRecord) => {
    if (!item.recurrenceInterval || !item.recurrenceUnit) return null;
    return `Repeats every ${intervalLabel(item.recurrenceInterval, item.recurrenceUnit)}`;
  };

  return (
    <div className="space-y-8">
      {mode === "new" && <form onSubmit={review} className="mx-auto w-full max-w-3xl space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">New broadcast</h2>
          <button type="button" className={btnGhost} disabled={pending} onClick={() => router.push("/admin/announcements/broadcast")}>Cancel</button>
        </div>
        <label className="block text-sm font-medium">
          Title
          <input className={`${input} mt-1 h-11`} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block text-sm font-medium">
          Message
          <textarea className={`${input} mt-1 min-h-32 py-2`} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <p className="-mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
          Use {"{name}"} to address each customer by first name. SMS uses only the message and is limited to {SMS_LIMIT} characters
          {channels.includes("sms") && ` (${body.length} now)`}.
        </p>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Send by</legend>
          <div className="grid grid-cols-2 gap-2">
            {CHANNELS.map((meta) => {
              const status = availability?.[meta.id] ?? { available: false };
              return (
                <label key={meta.id} title={status.available ? meta.hint : status.reason}
                  className={`flex items-center gap-2 rounded-xl border border-gray-300 px-3 py-2 text-sm dark:border-white/15 ${status.available ? "cursor-pointer" : "opacity-50"}`}>
                  <input type="checkbox" disabled={!status.available} checked={channels.includes(meta.id)} onChange={() => toggle(meta.id)} />
                  {meta.label}
                </label>
              );
            })}
          </div>
          {availability && CHANNELS.some((c) => !availability[c.id].available) && (
            <p className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">Greyed-out channels aren&apos;t set up yet. Hover for what&apos;s needed.</p>
          )}
        </fieldset>
        <label className="block text-sm font-medium">
          Send to
          <select className={`${input} mt-1 h-11`} value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
            {AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        {audience === "package" && (
          <label className="block text-sm font-medium">
            Package
            <select className={`${input} mt-1 h-11`} value={packageId} onChange={(e) => setPackageId(e.target.value)}>
              {packages?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <label className="block text-sm font-medium">
          Schedule for <span className="font-normal text-gray-600 dark:text-[#9FB3B7]">(optional)</span>
          <input
            type="datetime-local"
            className={`${input} mt-1 h-11`}
            value={scheduleAt}
            onChange={(e) => setScheduleAt(e.target.value)}
          />
          <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-[#9FB3B7]">Leave blank to send immediately. The time uses your local timezone.</span>
        </label>
        <fieldset className="space-y-3">
          <label className="block text-sm font-medium">
            Repeat
            <select className={`${input} mt-1 h-11`} value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              <option value="none">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom interval</option>
            </select>
          </label>
          {frequency !== "none" && (
            <>
              {frequency === "custom" && (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
                  <label className="block text-sm font-medium">
                    Every
                    <input type="number" min={1} max={365} className={`${input} mt-1 h-11`} value={customInterval} onChange={(e) => setCustomInterval(e.target.value)} />
                  </label>
                  <label className="block text-sm font-medium">
                    Interval
                    <select className={`${input} mt-1 h-11`} value={customUnit} onChange={(e) => setCustomUnit(e.target.value as RecurrenceUnit)}>
                      <option value="days">Days</option>
                      <option value="weeks">Weeks</option>
                      <option value="months">Months</option>
                    </select>
                  </label>
                </div>
              )}
              <label className="block text-sm font-medium">
                Stop repeating
                <select className={`${input} mt-1 h-11`} value={repeatEnd} onChange={(e) => setRepeatEnd(e.target.value as typeof repeatEnd)}>
                  <option value="never">Never (stop manually)</option>
                  <option value="date">On an end date</option>
                  <option value="count">After a number of sends</option>
                </select>
              </label>
              {repeatEnd === "date" && (
                <label className="block text-sm font-medium">
                  End date
                  <input type="datetime-local" className={`${input} mt-1 h-11`} value={repeatEndAt} onChange={(e) => setRepeatEndAt(e.target.value)} />
                </label>
              )}
              {repeatEnd === "count" && (
                <label className="block text-sm font-medium">
                  Total sends
                  <input type="number" min={2} max={1000} className={`${input} mt-1 h-11`} value={repeatCount} onChange={(e) => setRepeatCount(e.target.value)} />
                  <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-[#9FB3B7]">Includes the first scheduled send.</span>
                </label>
              )}
              <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">Repeats at the same local time. Monthly repeats use the same day of the month, or the last day when that month is shorter.</p>
            </>
          )}
        </fieldset>
        {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
        <button type="submit" className={`${btnPrimary} w-full`} disabled={pending}>
          {pending && confirm === null ? "Checking..." : "Review broadcast"}
        </button>
      </form>}

      {mode === "list" && <section className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5">
        <div className="flex flex-col gap-3 border-b border-gray-200 px-5 py-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">Broadcasts</h2>
          <Link href="/admin/announcements/broadcast/new" className={`${btnPrimary} flex w-full items-center justify-center sm:w-auto`}>
            Add new
          </Link>
        </div>
        {history.length === 0 ? (
          <p className="p-6 text-sm text-gray-600 dark:text-[#9FB3B7]">No broadcasts yet.</p>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-white/10">
            {history.map((item) => (
              <li key={item.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-medium">{item.title}</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[item.status]}`}>
                    {STATUS_LABEL[item.status]}
                    {item.status === "sending" && ` ${formatNumber(item.processed)}/${formatNumber(item.total)}`}
                  </span>
                </div>
                <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">
                  {item.status === "scheduled" && item.scheduledAt && <>Scheduled for {formatWhen(item.scheduledAt)} · </>}
                  {item.seriesId && <>{repeatDescription(item)} · Send {item.occurrenceNumber}{item.maxOccurrences ? ` of ${item.maxOccurrences}` : ""} · </>}
                  {formatWhen(item.createdAt)} ·{" "}
                  {item.audience === "package" ? `${item.packageName ?? "Package"} customers` : AUDIENCES.find((a) => a.id === item.audience)?.label} ·{" "}
                  {formatNumber(item.total)} recipients
                </p>
                <div className="flex flex-wrap gap-2 text-xs">
                  {item.channels.map((channel) => {
                    const r = item.results[channel];
                    return (
                      <span key={channel} className="rounded-md bg-gray-100 px-2 py-1 dark:bg-white/10">
                        {channelLabel(channel)}: {formatNumber(r?.sent ?? 0)} sent
                        {r && r.failed > 0 && `, ${formatNumber(r.failed)} failed`}
                        {r && r.skipped > 0 && `, ${formatNumber(r.skipped)} skipped`}
                      </span>
                    );
                  })}
                </div>
                {item.status === "scheduled" && item.seriesId && item.seriesActive && (
                  <button type="button" className={`${btnGhost} h-9 px-3 text-xs`} disabled={pending} onClick={() => setStopConfirm(item.id)}>
                    Stop recurrence
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {confirm !== null && (
        <Modal title={confirm.scheduledAt ? "Schedule this broadcast?" : "Send this broadcast?"} onClose={() => !pending && setConfirm(null)}>
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
            {confirm.scheduledAt ? (
              <>This will be sent {formatWhen(confirm.scheduledAt)} to </>
            ) : (
              <>This goes to </>
            )}
            <strong className="text-[#12343B] dark:text-[#EEF3F4]">{formatNumber(confirm.count)}</strong>{" "}
            {confirm.count === 1 ? "customer" : "customers"} by {channels.map(channelLabel).join(", ")}.
            {confirm.recurrenceLabel && <> {confirm.recurrenceLabel}, starting at the selected time{repeatEnd === "count" ? `, for ${repeatCount} sends total` : repeatEnd === "date" ? `, until ${repeatEndAt.replace("T", " ")}` : ", until stopped manually"}.</>}
            {!confirm.scheduledAt && " It can't be recalled once sent."}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={btnPrimary} disabled={pending} onClick={send}>
              {pending ? "Saving..." : confirm.recurrenceLabel ? "Schedule recurring broadcast" : confirm.scheduledAt ? "Schedule broadcast" : "Send now"}
            </button>
          </div>
        </Modal>
      )}
      {stopConfirm && (
        <Modal title="Stop recurring broadcast?" onClose={() => !pending && setStopConfirm(null)}>
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">This cancels the next scheduled send and stops future repeats. A send already in progress may still finish.</p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={() => setStopConfirm(null)}>Keep repeating</button>
            <button type="button" className={btnPrimary} disabled={pending} onClick={stopRecurrence}>{pending ? "Stopping..." : "Stop recurrence"}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
