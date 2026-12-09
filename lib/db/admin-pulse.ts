import "server-only";
import { getPool } from "@/lib/db";
import type { Permission } from "@/lib/admin/permissions";
import { type AttentionItem, type OverviewPulse } from "@/lib/admin/overview-pulse";

const TZ = "Africa/Lagos";
const REVENUE_WHERE = "status = 'success' and direction = 'debit'";

export async function getOverviewPulse(): Promise<OverviewPulse> {
  const { rows } = await getPool().query<{
    rev_now: number;
    rev_prev: number;
    tx_now: number;
    tx_prev: number;
    profit_now: number;
    success_rows: number;
    profit_rows: number;
    unknown_profit_rows: number;
    month_now: number;
    month_prev: number;
  }>(
    `with clock as (
       select now() as now_at, now() at time zone '${TZ}' as local_now
     ),
     bounds as (
       select
         date_trunc('day', local_now) at time zone '${TZ}' as day_start,
         (date_trunc('day', local_now) - interval '1 day') at time zone '${TZ}' as yesterday_start,
         (local_now - interval '1 day') at time zone '${TZ}' as yesterday_cutoff,
         date_trunc('month', local_now) at time zone '${TZ}' as month_start,
         (date_trunc('month', local_now) - interval '1 month') at time zone '${TZ}' as previous_month_start,
         (local_now - interval '1 month') at time zone '${TZ}' as previous_month_cutoff,
         now_at
       from clock
     )
     select
       coalesce(sum(t.amount) filter (where ${REVENUE_WHERE} and t.created_at >= b.day_start), 0)::float8 as rev_now,
       coalesce(sum(t.amount) filter (
         where ${REVENUE_WHERE} and t.created_at >= b.yesterday_start and t.created_at < b.yesterday_cutoff
       ), 0)::float8 as rev_prev,
       (count(*) filter (where t.direction = 'debit' and t.created_at >= b.day_start))::int as tx_now,
       (count(*) filter (
         where t.direction = 'debit' and t.created_at >= b.yesterday_start and t.created_at < b.yesterday_cutoff
       ))::int as tx_prev,
       coalesce(sum(t.amount - t.cost) filter (
         where ${REVENUE_WHERE} and t.created_at >= b.day_start and t.cost is not null
       ), 0)::float8 as profit_now,
       (count(*) filter (
         where ${REVENUE_WHERE} and t.created_at >= b.day_start
       ))::int as success_rows,
       (count(*) filter (
         where ${REVENUE_WHERE} and t.created_at >= b.day_start and t.cost is not null
       ))::int as profit_rows,
       (count(*) filter (
         where ${REVENUE_WHERE} and t.created_at >= b.day_start and t.cost is null
       ))::int as unknown_profit_rows,
       coalesce(sum(t.amount) filter (where ${REVENUE_WHERE} and t.created_at >= b.month_start), 0)::float8 as month_now,
       coalesce(sum(t.amount) filter (
         where ${REVENUE_WHERE}
           and t.created_at >= b.previous_month_start
           and t.created_at < b.previous_month_cutoff
       ), 0)::float8 as month_prev
     from transactions t cross join bounds b
     where t.created_at >= b.previous_month_start and t.created_at < b.now_at`,
  );
  const row = rows[0];
  if (!row) throw new Error("Could not calculate the admin overview pulse.");

  return {
    revenue: { current: row.rev_now, previous: row.rev_prev },
    transactions: { current: row.tx_now, previous: row.tx_prev },
    grossProfitToday:
      row.profit_rows > 0
        ? row.profit_now
        : row.success_rows === 0
          ? 0
          : null,
    grossProfitUnknownRows: row.unknown_profit_rows,
    month: { current: row.month_now, previous: row.month_prev },
  };
}

export async function getAttentionItems(can: (permission: Permission) => boolean): Promise<AttentionItem[]> {
  const pool = getPool();
  const jobs: Promise<AttentionItem[]>[] = [];

  if (can("transactions.view")) {
    jobs.push(
      pool
        .query<{
          pending: string;
          oldest_pending: Date | null;
          failed: string;
          oldest_failed: Date | null;
        }>(
          `select
             (count(*) filter (where status = 'pending'))::text as pending,
             min(created_at) filter (where status = 'pending') as oldest_pending,
             (count(*) filter (
               where status = 'failed' and created_at >= now() - interval '24 hours'
             ))::text as failed,
             min(created_at) filter (
               where status = 'failed' and created_at >= now() - interval '24 hours'
             ) as oldest_failed
           from transactions
           where direction = 'debit'
             and (status = 'pending' or (status = 'failed' and created_at >= now() - interval '24 hours'))`,
        )
        .then(({ rows }) => {
          const row = rows[0];
          if (!row) throw new Error("Could not load transaction attention items.");

          const items: AttentionItem[] = [];
          const pending = Number(row.pending);
          const failed = Number(row.failed);
          if (pending > 0) {
            items.push({
              id: "pending",
              label: "Pending purchases",
              hint: "Waiting on providers",
              actionLabel: "Review pending purchases",
              oldestAt: row.oldest_pending?.toISOString() ?? null,
              count: pending,
              href: "/admin/transactions/list?status=pending",
              tone: "urgent",
            });
          }
          if (failed > 0) {
            items.push({
              id: "failed",
              label: "Failed in the last 24 hours",
              hint: "Check the provider and refund status",
              actionLabel: "Review failed purchases",
              oldestAt: row.oldest_failed?.toISOString() ?? null,
              count: failed,
              href: "/admin/transactions/list?status=failed",
              tone: "urgent",
            });
          }
          return items;
        }),
    );
  }

  if (can("settings.manage")) {
    jobs.push(
      pool
        .query<{
          kind: "late_success" | "stuck_pending" | "wallet_funding";
          count: string;
          oldest_at: Date;
        }>(
          `select kind, count(*)::text as count, min(created_at) as oldest_at
           from reconciliation_items
           where status = 'open'
           group by kind`,
        )
        .then(({ rows }) => {
          const config = {
            late_success: {
              label: "Late provider successes",
              hint: "A provider confirmed an order previously marked failed",
              actionLabel: "Resolve reconciliation",
              tone: "urgent",
            },
            stuck_pending: {
              label: "Stuck pending purchases",
              hint: "Reconcile purchases still awaiting a provider response",
              actionLabel: "Check purchase status",
              tone: "urgent",
            },
            wallet_funding: {
              label: "Wallet deposits needing review",
              hint: "Verify the payment before crediting the wallet",
              actionLabel: "Review wallet deposits",
              tone: "review",
            },
          } as const;
          return rows.flatMap(({ kind, count, oldest_at }) => {
            const amount = Number(count);
            return amount > 0
              ? [{
                  id: kind,
                  ...config[kind],
                  oldestAt: oldest_at.toISOString(),
                  count: amount,
                  href: "/admin/transactions/reconciliation",
                }]
              : [];
          });
        }),
    );
  }

  if (can("customers.view")) {
    jobs.push(
      pool
        .query<{ count: string; oldest_at: Date }>(
          "select count(*)::text as count, min(created_at) as oldest_at from fraud_flags where status = 'open'",
        )
        .then(({ rows }) => {
          const row = rows[0];
          if (!row) throw new Error("Could not load open fraud flags.");
          const count = Number(row.count);
          return count > 0
            ? [{
                id: "fraud",
                label: "Open fraud flags",
                hint: "Customers waiting on a decision",
                actionLabel: "Review fraud flags",
                oldestAt: row.oldest_at.toISOString(),
                count,
                href: "/admin/users/fraud",
                tone: "review" as const,
              }]
            : [];
        }),
    );
  }

  if (can("support.manage")) {
    jobs.push(
      pool
        .query<{ count: string; oldest_at: Date }>(
          "select count(*)::text as count, min(last_message_at) as oldest_at from support_tickets where status = 'open'",
        )
        .then(({ rows }) => {
          const row = rows[0];
          if (!row) throw new Error("Could not load open support tickets.");
          const count = Number(row.count);
          return count > 0
            ? [{
                id: "support",
                label: "Tickets needing a reply",
                hint: "Customers are waiting for support",
                actionLabel: "Open support inbox",
                oldestAt: row.oldest_at.toISOString(),
                count,
                href: "/admin/support",
                tone: "review" as const,
              }]
            : [];
        }),
    );
  }

  const results = await Promise.allSettled(jobs);
  const items = results.flatMap((result) => {
    if (result.status === "fulfilled") return result.value;
    console.error("[db] Could not load one admin attention item", result.reason);
    return [];
  });
  const urgency = (tone: AttentionItem["tone"]) => (tone === "urgent" ? 0 : 1);
  const age = (item: AttentionItem) => (item.oldestAt ? Date.parse(item.oldestAt) : Number.MAX_SAFE_INTEGER);
  return items.sort((a, b) => urgency(a.tone) - urgency(b.tone) || age(a) - age(b));
}
