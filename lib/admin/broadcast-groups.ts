import type { BroadcastRecord, Channel, ChannelResult } from "@/lib/admin/announcements";

export type BroadcastGroup = {
  key: string;
  recurring: boolean;
  active: boolean;
  head: BroadcastRecord;
  next: BroadcastRecord | null;
  runs: BroadcastRecord[];
  sentCount: number;
  status: BroadcastRecord["status"];
  totals: Partial<Record<Channel, ChannelResult>>;
};

export type BroadcastFilter = "all" | "scheduled" | "recurring" | "sent" | "failed";

const timeOf = (item: BroadcastRecord) => new Date(item.scheduledAt ?? item.createdAt).getTime();

export function groupBroadcasts(history: BroadcastRecord[]): BroadcastGroup[] {
  const buckets = new Map<string, BroadcastRecord[]>();
  for (const item of history) {
    const key = item.seriesId ?? item.id;
    const list = buckets.get(key);
    if (list) list.push(item);
    else buckets.set(key, [item]);
  }

  const groups: BroadcastGroup[] = [];
  for (const [key, items] of buckets) {
    const upcoming = items.filter((item) => item.status === "scheduled").sort((a, b) => timeOf(a) - timeOf(b));
    const runs = items.filter((item) => item.status !== "scheduled").sort((a, b) => timeOf(b) - timeOf(a));
    const next = upcoming[0] ?? null;
    const head = next ?? runs[0] ?? items[0];

    const totals: BroadcastGroup["totals"] = {};
    for (const run of runs) {
      for (const [channel, result] of Object.entries(run.results) as [Channel, ChannelResult][]) {
        const sum = (totals[channel] ??= { sent: 0, failed: 0, pending: 0, skipped: 0 });
        sum.sent += result.sent;
        sum.failed += result.failed;
        sum.pending += result.pending ?? 0;
        sum.skipped += result.skipped;
      }
    }

    groups.push({
      key,
      recurring: items.some((item) => item.seriesId !== null),
      active: items.some((item) => item.seriesActive) && next !== null,
      head,
      next,
      runs,
      sentCount: runs.filter((run) => run.status === "sent").length,
      status: runs.some((run) => run.status === "sending")
        ? "sending"
        : next
          ? "scheduled"
          : head.status,
      totals,
    });
  }

  const rank = (group: BroadcastGroup) =>
    group.status === "sending" ? 0 : group.status === "scheduled" ? 1 : 2;
  return groups.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return rank(a) === 1
      ? timeOf(a.head) - timeOf(b.head)
      : timeOf(b.head) - timeOf(a.head);
  });
}

export function matchesFilter(group: BroadcastGroup, filter: BroadcastFilter): boolean {
  switch (filter) {
    case "scheduled":
      return group.next !== null;
    case "recurring":
      return group.recurring;
    case "sent":
      return group.status === "sent";
    case "failed":
      return group.status === "failed";
    default:
      return true;
  }
}
