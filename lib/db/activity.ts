import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";

export type ActivityCategory = "customer" | "api" | "system";
export type ActivityEvent = {
  id: string;
  category: ActivityCategory;
  customer: string;
  event: string;
  summary: string;
  meta: Record<string, unknown>;
  at: string;
};

export async function recordActivity(input: {
  category: ActivityCategory;
  customerId?: string | null;
  event: string;
  summary: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getPool().query(
      `insert into activity_events (id, category, customer_id, event, summary, meta)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        randomUUID(),
        input.category,
        input.customerId ?? null,
        input.event.slice(0, 100),
        input.summary.slice(0, 500),
        JSON.stringify(input.meta ?? {}),
      ],
    );
  } catch (error) {
    console.error("[activity] Could not record event", input.event, error);
  }
}

export async function listActivity(filters: { query: string; page: number; pageSize: number }) {
  const pool = getPool();
  const escaped = filters.query.trim().replace(/[!%_]/g, "!$&");
  const search = escaped ? `%${escaped}%` : null;
  const from = `from activity_events e
    left join customers c on c.id = e.customer_id
    where ($1::text is null or e.category ilike $1 escape '!' or e.event ilike $1 escape '!'
      or e.summary ilike $1 escape '!' or coalesce(c.username, c.name, e.customer_id, '') ilike $1 escape '!')`;
  const count = await pool.query<{ n: string }>(`select count(*)::text as n ${from}`, [search]);
  const total = Number(count.rows[0]?.n ?? 0);
  const pageSize = Math.max(1, Math.min(filters.pageSize, 100));
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, filters.page), pageCount);
  const { rows } = await pool.query<{
    id: string;
    category: ActivityCategory;
    customer_label: string | null;
    event: string;
    summary: string;
    meta: Record<string, unknown>;
    created_at: Date;
  }>(
    `select e.id, e.category, coalesce(c.username, c.name, e.customer_id, 'System') as customer_label,
            e.event, e.summary, e.meta, e.created_at
     ${from}
     order by e.created_at desc, e.id
     limit $2 offset $3`,
    [search, pageSize, (page - 1) * pageSize],
  );
  return {
    items: rows.map((row): ActivityEvent => ({
      id: row.id,
      category: row.category,
      customer: row.customer_label ?? "System",
      event: row.event,
      summary: row.summary,
      meta: row.meta ?? {},
      at: row.created_at.toISOString(),
    })),
    total,
    page,
  };
}
