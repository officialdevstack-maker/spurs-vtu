import "server-only";
import { getPool } from "@/lib/db";
import type { TxService, TxStatus } from "@/lib/dashboard-data";
import type { AdminOverview, AdminTransaction } from "@/lib/admin/overview-data";
import type { TransactionPlatform } from "@/lib/transaction-platform";
import { SERVICE_OPTIONS } from "@/lib/transactions-history";

const serviceLabel = (id: string) => SERVICE_OPTIONS.find((option) => option.id === id)?.label ?? id;

const BOUNDS = `cross join (
  select date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' as day_start,
         date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' as month_start
) b`;

const CHART_BOUNDS = `select
  date_trunc('day', now() at time zone 'Africa/Lagos') - interval '29 days' as first_day,
  date_trunc('day', now() at time zone 'Africa/Lagos') as last_day`;

export async function getAdminOverview(includeProviderBalance: boolean): Promise<AdminOverview> {
  const pool = getPool();
  const providerBalanceQuery = includeProviderBalance
    ? pool.query<{ total: string | null; providers: string }>(
        `select sum(balance)::text as total, count(balance)::text as providers
         from provider_balance`,
      )
    : Promise.resolve(null);
  const [
    customers,
    today,
    attention,
    month,
    transactionDays,
    userDays,
    platformTransactions,
    recent,
    float,
    providerBalance,
  ] = await Promise.all([
    pool.query<{ total: string; new_this_week: string }>(
      `select count(*)::text as total,
              (count(*) filter (where created_at >= now() - interval '7 days'))::text as new_this_week
       from customers`,
    ),
    pool.query<{ transactions: string; success: string; failed: string; revenue: string; data_volume_gb: string }>(
      `select count(*)::text as transactions,
              (count(*) filter (where t.status = 'success'))::text as success,
              (count(*) filter (where t.status = 'failed'))::text as failed,
              coalesce(sum(t.amount) filter (where t.status = 'success'), 0)::text as revenue,
              coalesce(sum(
                case when t.status = 'success' and t.service = 'data' and data_size.parts[1] is not null
                  then case when upper(data_size.parts[3]) = 'GB'
                    then data_size.parts[1]::numeric
                    else data_size.parts[1]::numeric / 1024
                  end
                  else 0
                end
              ), 0)::text as data_volume_gb
       from transactions t
       left join lateral (
         select regexp_match(t.title, '^([0-9]+([.][0-9]+)?)[[:space:]]*(GB|MB)', 'i') as parts
       ) data_size on true
       ${BOUNDS}
       where t.direction = 'debit' and t.created_at >= b.day_start`,
    ),
    pool.query<{ pending: string; failed: string }>(
      `select (count(*) filter (where status = 'pending'))::text as pending,
              (count(*) filter (where status = 'failed'))::text as failed
       from transactions
       where direction = 'debit' and created_at >= now() - interval '24 hours'`,
    ),
    pool.query<{ service: TxService; amount: string }>(
      `select t.service, sum(t.amount)::text as amount
       from transactions t ${BOUNDS}
       where t.direction = 'debit' and t.status = 'success' and t.created_at >= b.month_start
       group by t.service`,
    ),
    pool.query<{ day: string; count: string }>(
      `with bounds as (${CHART_BOUNDS}),
       days as (
         select generate_series(first_day, last_day, interval '1 day') as day
         from bounds
       ),
       daily as (
         select (t.created_at at time zone 'Africa/Lagos')::date as day, count(*)::text as count
         from transactions t cross join bounds b
         where t.direction = 'debit'
           and t.created_at >= b.first_day at time zone 'Africa/Lagos'
           and t.created_at < (b.last_day + interval '1 day') at time zone 'Africa/Lagos'
         group by 1
       )
       select days.day::date::text as day, coalesce(daily.count, '0') as count
       from days left join daily on daily.day = days.day::date
       order by days.day`,
    ),
    pool.query<{ day: string; count: string }>(
      `with bounds as (${CHART_BOUNDS}),
       days as (
         select generate_series(first_day, last_day, interval '1 day') as day
         from bounds
       ),
       daily as (
         select (c.created_at at time zone 'Africa/Lagos')::date as day, count(*)::text as count
         from customers c cross join bounds b
         where c.created_at >= b.first_day at time zone 'Africa/Lagos'
           and c.created_at < (b.last_day + interval '1 day') at time zone 'Africa/Lagos'
         group by 1
       )
       select days.day::date::text as day, coalesce(daily.count, '0') as count
       from days left join daily on daily.day = days.day::date
       order by days.day`,
    ),
    pool.query<{ platform: TransactionPlatform; count: string }>(
      `with bounds as (${CHART_BOUNDS})
       select t.platform, count(*)::text as count
       from transactions t cross join bounds b
       where t.direction = 'debit'
         and t.created_at >= b.first_day at time zone 'Africa/Lagos'
         and t.created_at < (b.last_day + interval '1 day') at time zone 'Africa/Lagos'
       group by t.platform
       order by t.platform`,
    ),
    pool.query<{
      id: string;
      service: TxService;
      title: string;
      amount: string;
      direction: "debit" | "credit";
      status: TxStatus;
      created_at: Date;
      username: string | null;
      name: string | null;
    }>(
      `select t.id, t.service, t.title, t.amount, t.direction, t.status, t.created_at, c.username, c.name
       from transactions t
       join customers c on c.id = t.customer_id
       order by t.created_at desc, t.id
       limit 6`,
    ),
    pool.query<{ total_kobo: string }>(
      "select coalesce(sum(balance_kobo), 0)::text as total_kobo from vtu_wallets",
    ),
    providerBalanceQuery,
  ]);

  const todayRow = today.rows[0];
  const success = Number(todayRow?.success ?? 0);
  const failed = Number(todayRow?.failed ?? 0);
  const settled = success + failed;
  const providerBalanceRow = providerBalance?.rows[0];

  const revenueByService = month.rows.map((row) => ({
    label: serviceLabel(row.service),
    amount: Number(row.amount),
  }));

  const transactions: AdminTransaction[] = recent.rows.map((row) => ({
    id: row.id,
    service: row.service,
    title: row.title,
    username: row.username ?? row.name ?? "unknown",
    amount: Number(row.amount),
    direction: row.direction,
    status: row.status,
    at: row.created_at.toISOString(),
  }));

  return {
    users: {
      total: Number(customers.rows[0]?.total ?? 0),
      newThisWeek: Number(customers.rows[0]?.new_this_week ?? 0),
    },
    walletFloat: Number(BigInt(float.rows[0]?.total_kobo ?? "0")) / 100,
    providerBalance: providerBalance
      ? {
          total: providerBalanceRow?.total === null || providerBalanceRow?.total === undefined
            ? null
            : Number(providerBalanceRow.total),
          providersWithBalance: Number(providerBalanceRow?.providers ?? 0),
        }
      : null,
    today: {
      revenue: Number(todayRow?.revenue ?? 0),
      dataVolumeGb: Number(todayRow?.data_volume_gb ?? 0),
      transactions: Number(todayRow?.transactions ?? 0),
      successRate: settled > 0 ? success / settled : 0,
    },
    attention: {
      pending: Number(attention.rows[0]?.pending ?? 0),
      failed: Number(attention.rows[0]?.failed ?? 0),
    },
    revenueByService,
    monthRevenue: revenueByService.reduce((sum, item) => sum + item.amount, 0),
    transactionsByDay: transactionDays.rows.map((row) => ({ day: row.day, count: Number(row.count) })),
    usersByDay: userDays.rows.map((row) => ({ day: row.day, count: Number(row.count) })),
    transactionsByPlatform: (["app", "api", "bot", "web"] as const).map((platform) => ({
      platform,
      count: Number(platformTransactions.rows.find((row) => row.platform === platform)?.count ?? 0),
    })),
    recent: transactions,
  };
}
