import "server-only";
import { getPool } from "@/lib/db";
import { recordActivity } from "@/lib/db/activity";
import type { DashboardData, Transaction, TxService, TxStatus } from "@/lib/dashboard-data";
import type { TransactionPlatform } from "@/lib/transaction-platform";
import { SERVICE_OPTIONS, type HistoryDays } from "@/lib/transactions-history";

export type NewTransaction = {
  id: string;
  customerId: string;
  service: TxService;
  title: string;
  detail: string;
  amount: number;
  cost: number | null;
  networkId: string | null;
  planId: string | null;
  providerId: string | null;
  phone: string | null;
  platform?: TransactionPlatform;
  cashbackUsed?: number;
};

export type HistoryFilters = {
  query: string;
  status: TxStatus | "all";
  service: TxService | "all";
  platform: TransactionPlatform | "all";
  direction: "all" | "debit" | "credit";
  days: HistoryDays;
  page: number;
  pageSize: number;
};

export type AdminDetail = {
  customerId: string;
  username: string | null;
  customerName: string | null;
  cost: number | null;
  providerName: string | null;
};

export type HistoryItem = Transaction & {
  platform: TransactionPlatform;
  failureReason: string | null;
  debited: boolean;
  refunded: boolean;
  cashbackUsed: number;
  admin?: AdminDetail;
};

type HistoryRow = {
  id: string;
  service: TxService;
  platform: TransactionPlatform;
  title: string;
  detail: string;
  amount: string;
  direction: "debit" | "credit";
  status: TxStatus;
  created_at: Date;
  failure_reason: string | null;
  debited: boolean;
  refunded: boolean;
  cashback_used: string;
  cost: string | null;
  customer_id: string;
  username: string | null;
  customer_name: string | null;
  provider_name: string | null;
};

export async function startTransaction(transaction: NewTransaction): Promise<boolean> {
  const result = await getPool().query(
    `insert into transactions
       (id, customer_id, service, title, detail, amount, cost, network_id, plan_id, provider_id, phone, cashback_used, platform)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     on conflict (id) do nothing`,
    [
      transaction.id,
      transaction.customerId,
      transaction.service,
      transaction.title,
      transaction.detail,
      transaction.amount,
      transaction.cost,
      transaction.networkId,
      transaction.planId,
      transaction.providerId,
      transaction.phone,
      transaction.cashbackUsed ?? 0,
      transaction.platform ?? "web",
    ],
  );
  const inserted = (result.rowCount ?? 0) > 0;
  if (inserted) {
    void recordActivity({
      category: "customer",
      customerId: transaction.customerId,
      event: "purchase.started",
      summary: `Started ${transaction.service} purchase`,
      meta: { platform: transaction.platform ?? "web" },
    });
  }
  return inserted;
}

export async function findTransaction(id: string, customerId: string) {
  const { rows } = await getPool().query<{
    status: TxStatus;
    title: string;
    failure_reason: string | null;
    platform: TransactionPlatform;
  }>("select status, title, failure_reason, platform from transactions where id = $1 and customer_id = $2", [id, customerId]);
  const row = rows[0];
  return row ? { status: row.status, title: row.title, failureReason: row.failure_reason, platform: row.platform } : null;
}

export async function markDebited(id: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await getPool().query("update transactions set debited = true, updated_at = now() where id = $1", [id]);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function markRefunded(id: string): Promise<void> {
  await getPool().query(
    "update transactions set refunded = true, updated_at = now() where id = $1 and status = 'failed'",
    [id],
  );
}

export async function finishTransaction(
  id: string,
  status: TxStatus,
  details: { reason?: string; response?: string; cost?: number | null } = {},
): Promise<void> {
  const result = await getPool().query<{ customer_id: string; service: TxService }>(
    `update transactions
     set status = $2, failure_reason = $3, provider_response = $4,
         cost = coalesce($5, cost), updated_at = now()
     where id = $1 and status = 'pending'
     returning customer_id, service`,
    [id, status, details.reason ?? null, details.response?.slice(0, 2000) ?? null, details.cost ?? null],
  );
  const transaction = result.rows[0];
  if (transaction) {
    void recordActivity({
      category: "customer",
      customerId: transaction.customer_id,
      event: status === "success" ? "purchase.succeeded" : "purchase.failed",
      summary: `${transaction.service} purchase ${status}`,
    });
  }
}

type TransactionRow = {
  id: string;
  service: TxService;
  title: string;
  detail: string;
  amount: string;
  direction: "debit" | "credit";
  status: TxStatus;
  created_at: Date;
};

async function queryHistory(filters: HistoryFilters, customerId: string | null) {
  const pool = getPool();
  const escaped = filters.query.trim().replace(/[!%_]/g, "!$&");
  const search = escaped ? `%${escaped}%` : null;
  const params = [
    customerId,
    filters.status === "all" ? null : filters.status,
    filters.service === "all" ? null : filters.service,
    filters.platform === "all" ? null : filters.platform,
    filters.direction === "all" ? null : filters.direction,
    search,
    filters.days === "all" ? null : Number(filters.days),
  ];
  const from = `from transactions t
    join customers c on c.id = t.customer_id
    left join providers p on p.id = t.provider_id
    where ($1::text is null or t.customer_id = $1)
      and ($2::text is null or t.status = $2)
      and ($3::text is null or t.service = $3)
      and ($4::text is null or t.platform = $4)
      and ($5::text is null or t.direction = $5)
      and ($6::text is null
           or t.title ilike $6 escape '!' or t.detail ilike $6 escape '!' or t.id ilike $6 escape '!'
           or c.username ilike $6 escape '!' or c.email ilike $6 escape '!')
      and ($7::int is null or t.created_at >= (
           (date_trunc('day', now() at time zone 'Africa/Lagos')
             - (($7::int - 1) * interval '1 day')) at time zone 'Africa/Lagos'
         ))`;

  const count = await pool.query<{
    count: string;
    wallet_in: string;
    sales_out: string;
  }>(
    `select count(*)::text as count,
            coalesce(sum(t.amount) filter (where t.direction = 'credit' and t.status = 'success'), 0)::text as wallet_in,
            coalesce(sum(t.amount) filter (where t.direction = 'debit' and t.status = 'success'), 0)::text as sales_out
     ${from}`,
    params,
  );
  const summary = count.rows[0];
  const total = Number(summary?.count ?? "0");
  const pageSize = Math.max(1, Math.min(filters.pageSize, 100));
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, filters.page), pageCount);

  const { rows } = await pool.query<HistoryRow>(
    `select t.id, t.service, t.title, t.detail, t.amount, t.direction, t.status, t.created_at,
            t.failure_reason, t.debited, t.refunded, t.cashback_used, t.cost, t.customer_id,
            t.platform, c.username, c.name as customer_name, p.name as provider_name
     ${from}
     order by t.created_at desc, t.id
     limit $8 offset $9`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return {
    rows,
    total,
    page,
    summary: {
      walletIn: Number(summary?.wallet_in ?? "0"),
      salesOut: Number(summary?.sales_out ?? "0"),
    },
  };
}

function toHistoryItem(row: HistoryRow, admin: boolean): HistoryItem {
  return {
    id: row.id,
    service: row.service,
    platform: row.platform,
    title: row.title,
    detail: row.detail,
    amount: Number(row.amount),
    direction: row.direction,
    status: row.status,
    at: row.created_at.toISOString(),
    failureReason: row.failure_reason,
    debited: row.debited,
    refunded: row.refunded,
    cashbackUsed: Number(row.cashback_used),
    ...(admin
      ? {
          admin: {
            customerId: row.customer_id,
            username: row.username,
            customerName: row.customer_name,
            cost: row.cost === null ? null : Number(row.cost),
            providerName: row.provider_name,
          },
        }
      : {}),
  };
}

export async function listCustomerTransactions(
  customerId: string,
  filters: HistoryFilters,
) {
  const { rows, total, page } = await queryHistory(filters, customerId);
  return { items: rows.map((row) => toHistoryItem(row, false)), total, page };
}

export async function listAdminTransactions(filters: HistoryFilters) {
  const { rows, total, page, summary } = await queryHistory(filters, null);
  return { items: rows.map((row) => toHistoryItem(row, true)), total, page, summary };
}

export type AdminTransactionDetail = {
  id: string;
  service: TxService;
  platform: TransactionPlatform;
  title: string;
  detail: string;
  amount: number;
  direction: "debit" | "credit";
  status: TxStatus;
  at: string;
  updatedAt: string;
  failureReason: string | null;
  providerResponse: string | null;
  debited: boolean;
  refunded: boolean;
  cashbackUsed: number;
  cost: number | null;
  customerId: string;
  customerName: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  providerName: string | null;
  networkName: string | null;
  planName: string | null;
};

export async function getAdminTransaction(id: string): Promise<AdminTransactionDetail | null> {
  const { rows } = await getPool().query<{
    id: string;
    service: TxService;
    platform: TransactionPlatform;
    title: string;
    detail: string;
    amount: string;
    direction: "debit" | "credit";
    status: TxStatus;
    created_at: Date;
    updated_at: Date;
    failure_reason: string | null;
    provider_response: string | null;
    debited: boolean;
    refunded: boolean;
    cashback_used: string;
    cost: string | null;
    customer_id: string;
    customer_name: string | null;
    username: string | null;
    email: string | null;
    phone: string | null;
    provider_name: string | null;
    network_name: string | null;
    plan_name: string | null;
  }>(
    `select t.id, t.service, t.platform, t.title, t.detail, t.amount, t.direction, t.status,
            t.created_at, t.updated_at, t.failure_reason, t.provider_response, t.debited, t.refunded,
            t.cashback_used, t.cost, t.customer_id, c.name as customer_name, c.username, c.email, t.phone,
            p.name as provider_name, n.name as network_name,
            concat_ws(' · ', dp.size, dp.validity) as plan_name
     from transactions t
     join customers c on c.id = t.customer_id
     left join providers p on p.id = t.provider_id
     left join networks n on n.id = t.network_id
     left join data_plans dp on dp.id = t.plan_id
     where t.id = $1`,
    [id],
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        service: row.service,
        platform: row.platform,
        title: row.title,
        detail: row.detail,
        amount: Number(row.amount),
        direction: row.direction,
        status: row.status,
        at: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
        failureReason: row.failure_reason,
        providerResponse: row.provider_response,
        debited: row.debited,
        refunded: row.refunded,
        cashbackUsed: Number(row.cashback_used),
        cost: row.cost === null ? null : Number(row.cost),
        customerId: row.customer_id,
        customerName: row.customer_name,
        username: row.username,
        email: row.email,
        phone: row.phone,
        providerName: row.provider_name,
        networkName: row.network_name,
        planName: row.plan_name,
      }
    : null;
}

export async function getRecentTransactions(customerId: string, limit = 5): Promise<Transaction[]> {
  const { rows } = await getPool().query<TransactionRow>(
    `select id, service, title, detail, amount, direction, status, created_at
     from transactions
     where customer_id = $1
     order by created_at desc, id
     limit $2`,
    [customerId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    service: row.service,
    title: row.title,
    detail: row.detail,
    amount: Number(row.amount),
    direction: row.direction,
    status: row.status,
    at: row.created_at.toISOString(),
  }));
}

export type ServiceSales = {
  service: TxService;
  sold: number;
  pending: number;
  failed: number;
  revenue: number;
  cost: number;
  profit: number;
  /** Successful sales with no cost recorded. They are left out of profit. */
  unknownCost: number;
};
export type DailySales = { day: string; sold: number; revenue: number; profit: number };
export type TopItem = { title: string; sold: number; revenue: number };
export type PlatformSales = {
  platform: TransactionPlatform;
  transactions: number;
  sold: number;
  pending: number;
  failed: number;
  revenue: number;
};
export type SalesReport = { services: ServiceSales[]; days: DailySales[]; top: TopItem[]; platforms: PlatformSales[] };

const SALES_WHERE = `where t.direction = 'debit'
    and t.created_at >= ($1::date)::timestamp at time zone 'Africa/Lagos'
    and t.created_at < (($2::date + 1)::timestamp) at time zone 'Africa/Lagos'`;

/** Sales between two Lagos dates, inclusive. Only successful debits count as revenue. */
export async function getSalesReport(from: string, to: string): Promise<SalesReport> {
  const pool = getPool();
  const params = [from, to];
  const [services, days, top, platforms] = await Promise.all([
    pool.query<{
      service: TxService;
      sold: string;
      pending: string;
      failed: string;
      revenue: string;
      cost: string;
      profit: string;
      unknown_cost: string;
    }>(
      `select t.service,
              count(*) filter (where t.status = 'success') as sold,
              count(*) filter (where t.status = 'pending') as pending,
              count(*) filter (where t.status = 'failed') as failed,
              coalesce(sum(t.amount) filter (where t.status = 'success'), 0) as revenue,
              coalesce(sum(t.cost) filter (where t.status = 'success'), 0) as cost,
              coalesce(sum(t.amount - t.cost) filter (where t.status = 'success' and t.cost is not null), 0) as profit,
              count(*) filter (where t.status = 'success' and t.cost is null) as unknown_cost
       from transactions t
       ${SALES_WHERE}
       group by t.service
       order by revenue desc`,
      params,
    ),
    pool.query<{ day: string; sold: string; revenue: string; profit: string }>(
      `select (t.created_at at time zone 'Africa/Lagos')::date::text as day,
              count(*) as sold,
              coalesce(sum(t.amount), 0) as revenue,
              coalesce(sum(t.amount - t.cost) filter (where t.cost is not null), 0) as profit
       from transactions t
       ${SALES_WHERE} and t.status = 'success'
       group by 1
       order by 1 desc`,
      params,
    ),
    pool.query<{ title: string; sold: string; revenue: string }>(
      `select t.title, count(*) as sold, sum(t.amount) as revenue
       from transactions t
       ${SALES_WHERE} and t.status = 'success'
       group by t.title
       order by sold desc, revenue desc
       limit 10`,
      params,
    ),
    pool.query<{
      platform: TransactionPlatform;
      transactions: string;
      sold: string;
      pending: string;
      failed: string;
      revenue: string;
    }>(
      `select t.platform,
              count(*) as transactions,
              count(*) filter (where t.status = 'success') as sold,
              count(*) filter (where t.status = 'pending') as pending,
              count(*) filter (where t.status = 'failed') as failed,
              coalesce(sum(t.amount) filter (where t.status = 'success'), 0) as revenue
       from transactions t
       ${SALES_WHERE}
       group by t.platform
       order by transactions desc, t.platform`,
      params,
    ),
  ]);

  return {
    services: services.rows.map((row) => ({
      service: row.service,
      sold: Number(row.sold),
      pending: Number(row.pending),
      failed: Number(row.failed),
      revenue: Number(row.revenue),
      cost: Number(row.cost),
      profit: Number(row.profit),
      unknownCost: Number(row.unknown_cost),
    })),
    days: days.rows.map((row) => ({
      day: row.day,
      sold: Number(row.sold),
      revenue: Number(row.revenue),
      profit: Number(row.profit),
    })),
    top: top.rows.map((row) => ({ title: row.title, sold: Number(row.sold), revenue: Number(row.revenue) })),
    platforms: platforms.rows.map((row) => ({
      platform: row.platform,
      transactions: Number(row.transactions),
      sold: Number(row.sold),
      pending: Number(row.pending),
      failed: Number(row.failed),
      revenue: Number(row.revenue),
    })),
  };
}

const serviceLabel = (id: string) => SERVICE_OPTIONS.find((option) => option.id === id)?.label ?? id;

/** What a customer has spent this month (Lagos time). Only successful debits count. */
export async function getMonthlySpend(customerId: string): Promise<DashboardData["spend"]> {
  const { rows } = await getPool().query<{ service: TxService; amount: string }>(
    `select service, sum(amount)::text as amount
     from transactions
     where customer_id = $1
       and direction = 'debit'
       and status = 'success'
       and created_at >= date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'
     group by service
     order by sum(amount) desc`,
    [customerId],
  );

  const byService = rows.map((row) => ({ label: serviceLabel(row.service), amount: Number(row.amount) }));
  return { total: byService.reduce((sum, item) => sum + item.amount, 0), byService };
}
