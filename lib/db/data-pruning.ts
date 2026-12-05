import "server-only";
import { getPool } from "@/lib/db";
import {
  DEFAULT_DATA_PRUNING_SETTINGS,
  parseDataPruningSettings,
  type DataPruningSettings,
  type PruneCategory,
} from "@/lib/admin/data-pruning";

const SETTINGS_KEY = "data_pruning";
const BATCH_SIZE = 1000;
const MAX_BATCHES_PER_CATEGORY = 5;

export async function getDataPruningSettings(): Promise<DataPruningSettings> {
  const { rows } = await getPool().query<{ value: string }>(
    "select value from app_settings where key = $1",
    [SETTINGS_KEY],
  );
  if (!rows[0]) return DEFAULT_DATA_PRUNING_SETTINGS;
  let value: unknown;
  try {
    value = JSON.parse(rows[0].value);
  } catch {
    throw new Error("Saved data-pruning settings are invalid JSON.");
  }
  const settings = parseDataPruningSettings(value);
  if (!settings) throw new Error("Saved data-pruning settings are invalid.");
  return settings;
}

export async function saveDataPruningSettings(settings: DataPruningSettings): Promise<void> {
  await getPool().query(
    `insert into app_settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [SETTINGS_KEY, JSON.stringify(settings)],
  );
}

const PRUNE_SQL: Record<PruneCategory, string[]> = {
  notifications: [`delete from vtu_notifications where id in (
    select id from vtu_notifications where read_at is not null and read_at < $1
    order by created_at limit $2
  )`],
  webhookDeliveries: [
    `delete from api_webhook_deliveries where id in (
    select id from api_webhook_deliveries where status in ('delivered', 'failed') and created_at < $1
    order by created_at limit $2
  )`,
    `delete from provider_webhook_events where id in (
    select id from provider_webhook_events where created_at < $1
    order by created_at limit $2
  )`,
  ],
  broadcasts: [
    `delete from broadcasts where id in (
      select id from broadcasts
      where status in ('sent', 'failed', 'cancelled') and finished_at is not null and finished_at < $1
      order by finished_at limit $2
    )`,
    `delete from broadcast_series s
      where s.active = false and s.created_at < $1
        and not exists (select 1 from broadcasts b where b.series_id = s.id)
      and s.id in (
        select id from broadcast_series
        where active = false and created_at < $1
          and not exists (select 1 from broadcasts b where b.series_id = broadcast_series.id)
        order by created_at limit $2
      )`,
  ],
  deviceTokens: [`delete from device_tokens where id in (
    select id from device_tokens where coalesce(last_used_at, created_at) < $1
    order by coalesce(last_used_at, created_at) limit $2
  )`],
  supportTickets: [`delete from support_tickets where id in (
    select id from support_tickets where status = 'closed' and last_message_at < $1
    order by last_message_at limit $2
  )`],
  activityEvents: [`delete from activity_events where id in (
    select id from activity_events where created_at < $1
    order by created_at limit $2
  )`],
};

export async function pruneExpiredData(settings: DataPruningSettings) {
  const pool = getPool();
  const deleted = {} as Record<PruneCategory, number>;

  for (const category of Object.keys(PRUNE_SQL) as PruneCategory[]) {
    const rule = settings[category];
    deleted[category] = 0;
    if (!rule.enabled) continue;

    const cutoff = new Date(Date.now() - rule.retentionDays * 86_400_000);
    for (const sql of PRUNE_SQL[category]) {
      for (let batch = 0; batch < MAX_BATCHES_PER_CATEGORY; batch++) {
        const result = await pool.query(sql, [cutoff, BATCH_SIZE]);
        const count = result.rowCount ?? 0;
        deleted[category] += count;
        if (count < BATCH_SIZE) break;
      }
    }
  }

  return deleted;
}
