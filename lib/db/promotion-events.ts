import "server-only";
import { getPool } from "@/lib/db";
import type { PromoService } from "@/lib/admin/promotions";
import type {
  PromotionAudience,
  PromotionEvent,
  PromotionEventFields,
} from "@/lib/admin/promotion-events";

type EventRow = {
  id: string;
  name: string;
  description: string;
  kind: "percent" | "fixed";
  value: string;
  max_discount: string | null;
  audience: PromotionAudience;
  services: PromoService[];
  starts_at: Date | null;
  expires_at: Date | null;
  active: boolean;
  used?: string;
};

const COLUMNS = `e.id, e.name, e.description, e.kind, e.value, e.max_discount, e.audience,
  e.services, e.starts_at, e.expires_at, e.active`;
const toEvent = (row: EventRow): PromotionEvent => ({
  id: row.id,
  name: row.name,
  description: row.description,
  kind: row.kind,
  value: Number(row.value),
  maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
  audience: row.audience,
  services: row.services,
  startsAt: row.starts_at?.toISOString() ?? null,
  expiresAt: row.expires_at?.toISOString() ?? null,
  active: row.active,
  used: Number(row.used ?? 0),
});

export async function listPromotionEvents(): Promise<PromotionEvent[]> {
  const { rows } = await getPool().query<EventRow>(
    `select ${COLUMNS},
            (select count(*)::text
             from promotion_event_redemptions r
             join transactions t on t.id = r.transaction_id
             where r.event_id = e.id and t.status <> 'failed') as used
     from promotion_events e
     order by e.created_at desc`,
  );
  return rows.map(toEvent);
}

export async function availablePromotionEvents(
  customerId: string,
  service: PromoService,
): Promise<PromotionEvent[]> {
  const { rows } = await getPool().query<EventRow>(
    `select ${COLUMNS}
     from promotion_events e
     where e.active and (e.starts_at is null or e.starts_at <= now())
       and (e.expires_at is null or e.expires_at > now())
       and (cardinality(e.services) = 0 or $2 = any(e.services))
       and (e.audience = 'all'
            or (e.audience = 'new' and not exists (
              select 1 from transactions t
              where t.customer_id = $1 and t.direction = 'debit' and t.status = 'success'
                and t.service <> 'wallet'
            ))
            or (e.audience = 'returning' and exists (
              select 1 from transactions t
              where t.customer_id = $1 and t.direction = 'debit' and t.status = 'success'
                and t.service <> 'wallet'
            )))
     order by e.created_at`,
    [customerId, service],
  );
  return rows.map(toEvent);
}

const values = (fields: PromotionEventFields) => [
  fields.name,
  fields.description,
  fields.kind,
  fields.value,
  fields.maxDiscount,
  fields.audience,
  fields.services,
  fields.startsAt,
  fields.expiresAt,
  fields.active,
];

export async function createPromotionEvent(id: string, fields: PromotionEventFields): Promise<boolean> {
  const result = await getPool().query(
    `insert into promotion_events
       (id, name, description, kind, value, max_discount, audience, services, starts_at, expires_at, active)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, ...values(fields)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updatePromotionEvent(id: string, fields: PromotionEventFields): Promise<boolean> {
  const result = await getPool().query(
    `update promotion_events
     set name = $2, description = $3, kind = $4, value = $5, max_discount = $6,
         audience = $7, services = $8, starts_at = $9, expires_at = $10, active = $11
     where id = $1`,
    [id, ...values(fields)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setPromotionEventActive(id: string, active: boolean): Promise<boolean> {
  const result = await getPool().query(
    "update promotion_events set active = $2 where id = $1",
    [id, active],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deletePromotionEvent(id: string): Promise<boolean> {
  const result = await getPool().query("delete from promotion_events where id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function reservePromotionEvent(input: {
  transactionId: string;
  eventId: string;
  customerId: string;
  service: PromoService;
  discount: number;
}): Promise<"ok" | "unavailable"> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ live: boolean }>(
      `select (active and (starts_at is null or starts_at <= now())
                     and (expires_at is null or expires_at > now())
                     and (cardinality(services) = 0 or $2 = any(services))
                     and (audience = 'all'
                          or (audience = 'new' and not exists (
                            select 1 from transactions t
                            where t.customer_id = $3 and t.direction = 'debit'
                              and t.status = 'success' and t.service <> 'wallet'
                          ))
                          or (audience = 'returning' and exists (
                            select 1 from transactions t
                            where t.customer_id = $3 and t.direction = 'debit'
                              and t.status = 'success' and t.service <> 'wallet'
                          ))) as live
       from promotion_events where id = $1 for update`,
      [input.eventId, input.service, input.customerId],
    );
    if (!rows[0]?.live) {
      await client.query("rollback");
      return "unavailable";
    }
    await client.query(
      `insert into promotion_event_redemptions (transaction_id, event_id, customer_id, discount)
       values ($1, $2, $3, $4)`,
      [input.transactionId, input.eventId, input.customerId, input.discount],
    );
    await client.query("commit");
    return "ok";
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
