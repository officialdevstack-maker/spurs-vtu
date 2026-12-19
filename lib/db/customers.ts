import "server-only";
import { getPool } from "@/lib/db";

export type CustomerStatus = "active" | "suspended";
export type CustomerSort = "newest" | "oldest" | "name" | "recent";

export type Customer = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  status: CustomerStatus;
  createdAt: string;
  lastSeenAt: string;
};

export type CustomerFilters = {
  query: string;
  status: CustomerStatus | "all";
  sort: CustomerSort;
  page: number;
  pageSize: number;
};

type CustomerRow = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  status: CustomerStatus;
  created_at: Date;
  last_seen_at: Date;
};

export type CustomerDetail = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  status: CustomerStatus;
  createdAt: string;
  lastSeenAt: string;
  packageName: string | null;
  fraudExempt: boolean;
  hasPin: boolean;
  staffRole: string | null;
};

export class CustomerRepository {
  constructor(private readonly poolProvider: typeof getPool = getPool) {}

  async list(
    filters: CustomerFilters,
  ): Promise<{ customers: Customer[]; total: number; page: number }> {
    const pool = this.poolProvider();
    const normalizedQuery = filters.query.trim().replace(/[!%_]/g, "!$&");
    const search = normalizedQuery ? `%${normalizedQuery}%` : null;
    const status = filters.status === "all" ? null : filters.status;
    const pageSize = Math.max(1, Math.min(filters.pageSize, 100));
    const params = [search, status];
    const orderBy = {
      newest: "c.created_at desc, c.id",
      oldest: "c.created_at asc, c.id",
      name: "lower(coalesce(nullif(c.name, ''), nullif(c.username, ''), c.email, c.id)), c.created_at desc, c.id",
      recent: "c.last_seen_at desc nulls last, c.created_at desc, c.id",
    }[filters.sort];
    const from = `from customers c
      where ($1::text is null or c.name ilike $1 escape '!'
             or c.username ilike $1 escape '!' or c.email ilike $1 escape '!')
        and ($2::text is null or c.status = $2)`;
    const count = await pool.query<{ count: string }>(`select count(*)::text as count ${from}`, params);
    const total = Number(count.rows[0]?.count ?? "0");
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / pageSize);
    const page = Math.min(Math.max(1, filters.page), pageCount, maxPage);
    const offset = (page - 1) * pageSize;
    const rows = await pool.query<CustomerRow>(
      `select c.id, c.name, c.username, c.email, c.status, c.created_at, c.last_seen_at
       ${from}
      order by ${orderBy}
       limit $3 offset $4`,
      [...params, pageSize, offset],
    );
    return { customers: rows.rows.map((row) => this.toCustomer(row)), total, page };
  }

  async sync(user: {
    sub: string;
    name?: string;
    username?: string;
    email?: string;
    phone?: string;
  }): Promise<CustomerStatus> {
    const { rows } = await this.poolProvider().query<{ status: CustomerStatus }>(
      `insert into customers (id, name, username, email, phone, package_id)
       values ($1, $2, $3, $4, $5, coalesce((select id from packages where is_default limit 1), 'basic'))
       on conflict (id) do update
         set name = coalesce(excluded.name, customers.name),
             username = coalesce(excluded.username, customers.username),
             email = coalesce(excluded.email, customers.email),
             phone = coalesce(excluded.phone, customers.phone),
             last_seen_at = now()
       returning status`,
      [user.sub, user.name ?? null, user.username ?? null, user.email ?? null, user.phone ?? null],
    );
    const customer = rows[0];
    if (!customer) throw new Error("Customer sync did not return a row.");
    return customer.status;
  }

  async updateStatus(id: string, status: CustomerStatus): Promise<boolean> {
    const { rowCount } = await this.poolProvider().query(
      "update customers set status = $2 where id = $1",
      [id, status],
    );
    return rowCount === 1;
  }

  async syncPhone(id: string, phone: string): Promise<void> {
    await this.poolProvider().query(
      "update customers set phone = $2 where id = $1",
      [id, phone],
    );
  }

  async findByIdentifier(
    identifier: string,
  ): Promise<{ id: string; name: string | null; username: string | null } | null> {
    const typed = identifier.trim();
    const key = typed.replace(/^@/, "").toLowerCase();
    const { rows } = await this.poolProvider().query<{
      id: string;
      name: string | null;
      username: string | null;
    }>(
      `select id, name, username from customers
       where lower(username) = $1 or lower(email) = $1 or phone = $2 or id = $2
       limit 1`,
      [key, typed],
    );
    return rows[0] ?? null;
  }

  async getDetail(id: string): Promise<CustomerDetail | null> {
    const { rows } = await this.poolProvider().query<{
      id: string;
      name: string | null;
      username: string | null;
      email: string | null;
      phone: string | null;
      status: CustomerStatus;
      created_at: Date;
      last_seen_at: Date;
      package_name: string | null;
      fraud_exempt: boolean;
      has_pin: boolean;
      staff_role: string | null;
    }>(
      `select c.id, c.name, c.username, c.email, c.phone, c.status, c.created_at, c.last_seen_at,
              p.name as package_name, c.fraud_exempt,
              exists(select 1 from customer_pins cp where cp.customer_id = c.id and cp.pin_hash is not null) as has_pin,
              r.name as staff_role
         from customers c
         left join packages p on p.id = c.package_id
         left join staff_members s on s.customer_id = c.id
         left join roles r on r.id = s.role_id
        where c.id = $1`,
      [id],
    );
    const row = rows[0];
    return row
      ? {
          id: row.id,
          name: row.name,
          username: row.username,
          email: row.email,
          phone: row.phone,
          status: row.status,
          createdAt: row.created_at.toISOString(),
          lastSeenAt: row.last_seen_at.toISOString(),
          packageName: row.package_name,
          fraudExempt: row.fraud_exempt,
          hasPin: row.has_pin,
          staffRole: row.staff_role,
        }
      : null;
  }

  private toCustomer(row: CustomerRow): Customer {
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      lastSeenAt: row.last_seen_at.toISOString(),
    };
  }
}

const customerRepository = new CustomerRepository();

export async function listCustomers(filters: CustomerFilters) {
  return customerRepository.list(filters);
}

export async function syncCustomer(user: {
  sub: string;
  name?: string;
  username?: string;
  email?: string;
  phone?: string;
}): Promise<CustomerStatus> {
  return customerRepository.sync(user);
}

export async function syncCustomerPhone(id: string, phone: string): Promise<void> {
  await customerRepository.syncPhone(id, phone);
}

export async function touchLastSeen(customerId: string): Promise<void> {
  await getPool().query(
    `update customers
        set last_seen_at = now()
      where id = $1
        and (last_seen_at is null or last_seen_at < now() - interval '1 minute')`,
    [customerId],
  );
}

export async function updateCustomerStatus(
  id: string,
  status: CustomerStatus,
): Promise<boolean> {
  return customerRepository.updateStatus(id, status);
}

export async function findCustomerByIdentifier(identifier: string) {
  return customerRepository.findByIdentifier(identifier);
}

export async function getCustomerDetail(id: string): Promise<CustomerDetail | null> {
  return customerRepository.getDetail(id);
}
