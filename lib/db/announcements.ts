import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import {
  type Audience,
  type BroadcastRecord,
  type BroadcastResults,
  type Channel,
  type NotificationItem,
  type Recipient,
  type WelcomePopup,
} from "@/lib/admin/announcements";
import { nextBroadcastOccurrence, type RecurrenceUnit } from "@/lib/broadcast-recurrence";

const changed = (r: { rowCount: number | null }) => (r.rowCount ?? 0) > 0;

type PopupRow = {
  enabled: boolean;
  show_repeatedly: boolean;
  title: string;
  body: string;
  cta_label: string;
  cta_href: string;
  version: number;
};

const toPopup = (row: PopupRow): WelcomePopup => ({
  enabled: row.enabled,
  showRepeatedly: row.show_repeatedly,
  title: row.title,
  body: row.body,
  ctaLabel: row.cta_label,
  ctaHref: row.cta_href,
  version: row.version,
});

export async function getWelcomePopup(): Promise<WelcomePopup> {
  const { rows } = await getPool().query<PopupRow>(
    "select enabled, show_repeatedly, title, body, cta_label, cta_href, version from welcome_popup where id = 'welcome'",
  );
  return rows[0] ? toPopup(rows[0]) : { enabled: false, showRepeatedly: false, title: "", body: "", ctaLabel: "", ctaHref: "", version: 1 };
}

export async function saveWelcomePopup(popup: Omit<WelcomePopup, "version">): Promise<void> {
  await getPool().query(
    `insert into welcome_popup (id, enabled, show_repeatedly, title, body, cta_label, cta_href)
     values ('welcome', $1, $2, $3, $4, $5, $6)
     on conflict (id) do update
       set enabled = excluded.enabled, show_repeatedly = excluded.show_repeatedly,
           title = excluded.title, body = excluded.body, cta_label = excluded.cta_label,
           cta_href = excluded.cta_href,
           updated_at = now()`,
    [popup.enabled, popup.showRepeatedly, popup.title, popup.body, popup.ctaLabel, popup.ctaHref],
  );
}

export async function getUnseenWelcome(customerId: string): Promise<WelcomePopup | null> {
  const { rows } = await getPool().query<PopupRow>(
    `select w.enabled, w.show_repeatedly, w.title, w.body, w.cta_label, w.cta_href, w.version
     from welcome_popup w
     join customers c on c.id = $1
     where w.enabled and (w.show_repeatedly or c.welcome_seen_version < w.version)`,
    [customerId],
  );
  return rows[0] ? toPopup(rows[0]) : null;
}

export async function markWelcomeSeen(customerId: string, version: number): Promise<void> {
  await getPool().query(
    "update customers set welcome_seen_version = greatest(welcome_seen_version, $2) where id = $1",
    [customerId, version],
  );
}

export async function insertNotification(n: {
  id: string;
  customerId: string;
  title: string;
  body: string;
}): Promise<void> {
  await getPool().query(
    `insert into vtu_notifications (id, customer_id, title, body) values ($1, $2, $3, $4)
     on conflict (id) do nothing`,
    [n.id, n.customerId, n.title, n.body],
  );
}

export async function insertSystemNotifications(
  broadcastId: string,
  items: { customerId: string; title: string; body: string }[],
): Promise<number> {
  if (items.length === 0) return 0;
  const result = await getPool().query(
    `insert into vtu_notifications (id, customer_id, title, body, broadcast_id)
     select $1::text || ':' || t.customer_id, t.customer_id, t.title, t.body, $1::text
     from unnest($2::text[], $3::text[], $4::text[]) as t(customer_id, title, body)
     on conflict (id) do nothing`,
    [broadcastId, items.map((i) => i.customerId), items.map((i) => i.title), items.map((i) => i.body)],
  );
  return result.rowCount ?? 0;
}

export async function getUnreadCount(customerId: string): Promise<number> {
  const { rows } = await getPool().query<{ n: string }>(
    "select count(*)::text as n from vtu_notifications where customer_id = $1 and read_at is null",
    [customerId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function listNotifications(customerId: string, limit = 50): Promise<NotificationItem[]> {
  const { rows } = await getPool().query<{
    id: string;
    title: string;
    body: string;
    read_at: Date | null;
    created_at: Date;
  }>(
    `select id, title, body, read_at, created_at from vtu_notifications
     where customer_id = $1 order by created_at desc, id limit $2`,
    [customerId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    read: row.read_at !== null,
    at: row.created_at.toISOString(),
  }));
}

export async function markAllNotificationsRead(customerId: string): Promise<void> {
  await getPool().query("update vtu_notifications set read_at = now() where customer_id = $1 and read_at is null", [customerId]);
}

const AUDIENCE_WHERE = `c.status = 'active'
  and ($1 = 'all'
       or ($1 = 'package' and c.package_id = $2)
       or ($1 = 'staff' and exists (select 1 from staff_members s where s.customer_id = c.id)))`;

export async function countAudience(audience: Audience, packageId: string | null): Promise<number> {
  const { rows } = await getPool().query<{ n: string }>(
    `select count(*)::text as n from customers c where ${AUDIENCE_WHERE}`,
    [audience, packageId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function nextAudienceChunk(
  audience: Audience,
  packageId: string | null,
  cursor: string | null,
  limit: number,
): Promise<Recipient[]> {
  const { rows } = await getPool().query<Recipient>(
    `select c.id, c.name, c.username, c.email, c.phone,
            coalesce(s.notify_email, true) as "notifyEmail",
            coalesce(s.notify_sms, true) as "notifySms",
            coalesce(s.notify_push, true) as "notifyPush",
            coalesce(s.notify_promotions, true) as "notifyPromotions"
     from customers c
     left join customer_settings s on s.customer_id = c.id
     where ${AUDIENCE_WHERE} and ($3::text is null or c.id > $3)
     order by c.id limit $4`,
    [audience, packageId, cursor, limit],
  );
  return rows;
}

export async function createBroadcast(b: {
  id: string;
  title: string;
  body: string;
  channels: Channel[];
  audience: Audience;
  packageId: string | null;
  total: number;
  createdBy: string;
  status: "sending" | "scheduled";
  scheduledAt: Date | null;
  recurrence?: {
    id: string;
    intervalCount: number;
    intervalUnit: RecurrenceUnit;
    anchorDay: number;
    timeZone: string;
    endsAt: Date | null;
    maxOccurrences: number | null;
  } | null;
}): Promise<void> {
  const recurrence = b.recurrence ?? null;
  if (!recurrence) {
    await getPool().query(
      `insert into broadcasts (id, title, body, channels, audience, package_id, total, created_by, status, scheduled_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [b.id, b.title, b.body, b.channels, b.audience, b.packageId, b.total, b.createdBy, b.status, b.scheduledAt],
    );
    return;
  }

  if (!b.scheduledAt || b.status !== "scheduled") {
    throw new Error("Recurring broadcasts must have a scheduled send time.");
  }

  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query(
      `insert into broadcast_series
        (id, interval_count, interval_unit, anchor_day, time_zone, ends_at, max_occurrences)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [recurrence.id, recurrence.intervalCount, recurrence.intervalUnit, recurrence.anchorDay, recurrence.timeZone, recurrence.endsAt, recurrence.maxOccurrences],
    );
    await client.query(
      `insert into broadcasts
        (id, title, body, channels, audience, package_id, total, created_by, status, scheduled_at, series_id, occurrence_number)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)`,
      [b.id, b.title, b.body, b.channels, b.audience, b.packageId, b.total, b.createdBy, b.status, b.scheduledAt, recurrence.id],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export type BroadcastJob = {
  id: string;
  title: string;
  body: string;
  channels: Channel[];
  audience: Audience;
  packageId: string | null;
  processed: number;
  results: BroadcastResults;
  cursor: string | null;
};

export async function claimBroadcast(id: string): Promise<BroadcastJob | null> {
  const { rows } = await getPool().query<{
    id: string;
    title: string;
    body: string;
    channels: Channel[];
    audience: Audience;
    package_id: string | null;
    processed: number;
    results: BroadcastResults;
    cursor: string | null;
  }>(
    `update broadcasts set locked_until = now() + interval '3 minutes'
     where id = $1 and status = 'sending' and (locked_until is null or locked_until < now())
     returning id, title, body, channels, audience, package_id, processed, results, cursor`,
    [id],
  );
  const row = rows[0];
  return row ? {
    id: row.id,
    title: row.title,
    body: row.body,
    channels: row.channels,
    audience: row.audience,
    packageId: row.package_id,
    processed: row.processed,
    results: row.results ?? {},
    cursor: row.cursor,
  } : null;
}

export async function saveProgress(
  id: string,
  progress: { cursor: string | null; processed: number; results: BroadcastResults },
  release = false,
): Promise<void> {
  await getPool().query(
    `update broadcasts
     set cursor = $2, processed = $3, results = $4::jsonb,
         locked_until = case when $5 then null else now() + interval '3 minutes' end
     where id = $1`,
    [id, progress.cursor, progress.processed, JSON.stringify(progress.results), release],
  );
}

export async function finishBroadcast(id: string, status: "sent" | "failed"): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const ref = await client.query<{ series_id: string | null }>(
      "select series_id from broadcasts where id = $1",
      [id],
    );
    if (!ref.rows[0]) {
      await client.query("commit");
      return false;
    }

    const seriesId = ref.rows[0].series_id;
    const seriesResult = seriesId
      ? await client.query<{
          id: string;
          interval_count: number;
          interval_unit: RecurrenceUnit;
          anchor_day: number;
          time_zone: string;
          ends_at: Date | null;
          max_occurrences: number | null;
          occurrence_count: number;
          active: boolean;
        }>(
          `select id, interval_count, interval_unit, anchor_day, time_zone, ends_at,
                  max_occurrences, occurrence_count, active
           from broadcast_series where id = $1 for update`,
          [seriesId],
        )
      : null;

    const finished = await client.query<{
      id: string;
      title: string;
      body: string;
      channels: Channel[];
      audience: Audience;
      package_id: string | null;
      total: number;
      created_by: string | null;
      scheduled_at: Date | null;
      series_id: string | null;
      occurrence_number: number;
    }>(
      `update broadcasts
       set status = $2, locked_until = null, finished_at = now()
       where id = $1 and status = 'sending'
       returning id, title, body, channels, audience, package_id, total, created_by,
                 scheduled_at, series_id, occurrence_number`,
      [id, status],
    );
    const job = finished.rows[0];
    if (!job) {
      await client.query("commit");
      return false;
    }

    const series = seriesResult?.rows[0];
    if (series?.active) {
      if (status !== "sent" || !job.scheduled_at ||
          (series.max_occurrences !== null && series.occurrence_count >= series.max_occurrences)) {
        await client.query("update broadcast_series set active = false where id = $1", [series.id]);
      } else {
        const nextAt = nextBroadcastOccurrence(
          job.scheduled_at,
          series.interval_count,
          series.interval_unit,
          series.anchor_day,
          series.time_zone,
        );
        if (series.ends_at && nextAt.getTime() > series.ends_at.getTime()) {
          await client.query("update broadcast_series set active = false where id = $1", [series.id]);
        } else {
          await client.query(
            `insert into broadcasts
              (id, title, body, channels, audience, package_id, total, created_by,
               status, scheduled_at, series_id, occurrence_number)
             values ($1, $2, $3, $4, $5, $6, $7, $8, 'scheduled', $9, $10, $11)`,
            [
              randomUUID(), job.title, job.body, job.channels, job.audience, job.package_id,
              job.total, job.created_by, nextAt, series.id, job.occurrence_number + 1,
            ],
          );
          await client.query(
            "update broadcast_series set occurrence_count = occurrence_count + 1 where id = $1",
            [series.id],
          );
        }
      }
    }

    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function stopBroadcastSeries(broadcastId: string): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ series_id: string }>(
      `select series_id from broadcasts
       where id = $1 and status = 'scheduled' and series_id is not null`,
      [broadcastId],
    );
    const seriesId = rows[0]?.series_id;
    if (!seriesId) {
      await client.query("commit");
      return false;
    }

    const series = await client.query<{ active: boolean }>(
      "select active from broadcast_series where id = $1 for update",
      [seriesId],
    );
    if (!series.rows[0]?.active) {
      await client.query("commit");
      return false;
    }

    await client.query("update broadcast_series set active = false where id = $1", [seriesId]);
    await client.query(
      `update broadcasts set status = 'cancelled', locked_until = null, finished_at = now()
       where series_id = $1 and status = 'scheduled'`,
      [seriesId],
    );
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listSendingBroadcastIds(limit = 3): Promise<string[]> {
  const { rows } = await getPool().query<{ id: string }>(
    "select id from broadcasts where status = 'sending' order by created_at limit $1",
    [limit],
  );
  return rows.map((row) => row.id);
}

export async function activateDueBroadcasts(limit = 3): Promise<string[]> {
  const { rows } = await getPool().query<{ id: string }>(
    `with due as (
       select id from broadcasts
       where status = 'scheduled' and scheduled_at <= now()
       order by scheduled_at, id
       limit $1
       for update skip locked
     )
     update broadcasts b set status = 'sending'
     from due
     where b.id = due.id
     returning b.id`,
    [limit],
  );
  return rows.map((row) => row.id);
}

export async function listBroadcasts(limit = 15): Promise<BroadcastRecord[]> {
  const { rows } = await getPool().query<{
    id: string;
    title: string;
    body: string;
    channels: Channel[];
    audience: Audience;
    package_name: string | null;
    status: BroadcastRecord["status"];
    total: number;
    processed: number;
    results: BroadcastResults;
    created_at: Date;
    scheduled_at: Date | null;
    series_id: string | null;
    series_active: boolean | null;
    interval_count: number | null;
    interval_unit: RecurrenceUnit | null;
    occurrence_number: number;
    max_occurrences: number | null;
    recurrence_ends_at: Date | null;
    finished_at: Date | null;
  }>(
    `select b.id, b.title, b.body, b.channels, b.audience, p.name as package_name, b.status,
            b.total, b.processed, b.results, b.created_at, b.scheduled_at, b.series_id,
            s.active as series_active, s.interval_count, s.interval_unit, b.occurrence_number,
            s.max_occurrences, s.ends_at as recurrence_ends_at, b.finished_at
     from broadcasts b left join packages p on p.id = b.package_id
     left join broadcast_series s on s.id = b.series_id
     order by b.created_at desc limit $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    channels: row.channels,
    audience: row.audience,
    packageName: row.package_name,
    status: row.status,
    total: row.total,
    processed: row.processed,
    results: row.results ?? {},
    createdAt: row.created_at.toISOString(),
    scheduledAt: row.scheduled_at?.toISOString() ?? null,
    seriesId: row.series_id,
    seriesActive: row.series_active ?? false,
    recurrenceInterval: row.interval_count,
    recurrenceUnit: row.interval_unit,
    occurrenceNumber: row.series_id ? row.occurrence_number : null,
    maxOccurrences: row.max_occurrences,
    recurrenceEndsAt: row.recurrence_ends_at?.toISOString() ?? null,
    finishedAt: row.finished_at?.toISOString() ?? null,
  }));
}
