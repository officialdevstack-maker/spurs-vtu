import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { recordActivity } from "@/lib/db/activity";
import type { TxStatus } from "@/lib/dashboard-data";

export type AppDownloadRewardSettings = {
  enabled: boolean;
  claimCap: number;
  durationDays: number;
  startsAt: string | null;
  endsAt: string | null;
};

export type AppDownloadRewardNetwork = { id: string; name: string };

export type AppDownloadRewardPlan = {
  id: string;
  networkId: string;
  networkName: string;
  typeLabel: string;
  size: string;
  cost: number;
  providerId: string | null;
  providerPlanId: string;
};

export type AppDownloadRewardClaim = {
  transactionId: string;
  networkId: string;
  status: TxStatus;
  createdAt: string;
};

export type AppDownloadRewardEligibility = {
  campaign: AppDownloadRewardSettings;
  claimedCount: number;
  installVerifiedAt: string | null;
  hasQualifyingPurchase: boolean;
  registeredPhone: string | null;
  claim: AppDownloadRewardClaim | null;
};

export async function getAppDownloadRewardSettings(): Promise<AppDownloadRewardSettings> {
  const { rows } = await getPool().query<{
    enabled: boolean;
    claim_cap: number;
    duration_days: number;
    starts_at: Date | null;
    ends_at: Date | null;
  }>(
    `select enabled, claim_cap, duration_days, starts_at,
            starts_at + make_interval(days => duration_days) as ends_at
       from app_download_reward_settings
      where id = 'main'`,
  );
  const row = rows[0];
  if (!row) throw new Error("App download reward settings are missing; run database migrations.");
  return {
    enabled: row.enabled,
    claimCap: row.claim_cap,
    durationDays: row.duration_days,
    startsAt: row.starts_at?.toISOString() ?? null,
    endsAt: row.ends_at?.toISOString() ?? null,
  };
}

export async function getAppDownloadRewardStats(): Promise<{ verified: number; claimed: number }> {
  const { rows } = await getPool().query<{ verified: string; claimed: string }>(
    `select
       (select count(*) from app_download_reward_installs)::text as verified,
       (select count(*)
          from app_download_reward_claims c
          join transactions t on t.id = c.transaction_id
         where t.status in ('pending', 'success'))::text as claimed`,
  );
  return { verified: Number(rows[0]?.verified ?? 0), claimed: Number(rows[0]?.claimed ?? 0) };
}

export async function getAppDownloadRewardNetworks(): Promise<AppDownloadRewardNetwork[]> {
  const { rows } = await getPool().query<{ id: string; name: string }>(
    `select distinct n.id, n.name
       from networks n
       join data_plans p on p.network_id = n.id and p.active
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where n.enabled
        and ((p.unit = 'gb' and p.volume = 1) or (p.unit = 'mb' and p.volume = 1024))
        and exists (
          select 1
            from providers pr
            join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
           where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by n.name`,
  );
  return rows;
}

export async function getAppDownloadRewardPlan(networkId: string): Promise<AppDownloadRewardPlan | null> {
  const { rows } = await getPool().query<{
    id: string;
    network_id: string;
    network_name: string;
    type_label: string;
    size: string;
    cost: string;
    provider_id: string | null;
    provider_plan_id: string;
  }>(
    `select p.id, p.network_id, n.name as network_name, dt.label as type_label, p.size, p.cost,
            p.provider_id, p.provider_plan_id
       from data_plans p
       join networks n on n.id = p.network_id and n.enabled
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where p.network_id = $1 and p.active
        and ((p.unit = 'gb' and p.volume = 1) or (p.unit = 'mb' and p.volume = 1024))
        and exists (
          select 1
            from providers pr
            join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
           where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by p.cost, p.price
      limit 1`,
    [networkId],
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        networkId: row.network_id,
        networkName: row.network_name,
        typeLabel: row.type_label,
        size: row.size,
        cost: Number(row.cost),
        providerId: row.provider_id,
        providerPlanId: row.provider_plan_id,
      }
    : null;
}

export async function getAppDownloadRewardEligibility(customerId: string): Promise<AppDownloadRewardEligibility> {
  const pool = getPool();
  const [campaign, stats, customer, installation, purchase, claim] = await Promise.all([
    getAppDownloadRewardSettings(),
    getAppDownloadRewardStats(),
    pool.query<{ phone: string | null }>("select phone from customers where id = $1", [customerId]),
    pool.query<{ verified_at: Date }>(
      "select verified_at from app_download_reward_installs where customer_id = $1",
      [customerId],
    ),
    pool.query<{ eligible: boolean }>(
      `select exists (
         select 1
           from transactions t
           join app_download_reward_installs i on i.customer_id = t.customer_id
          where t.customer_id = $1
            and t.platform = 'app'
            and t.service in ('airtime', 'data', 'cable', 'electricity')
            and t.status = 'success'
            and t.created_at > i.verified_at
       ) as eligible`,
      [customerId],
    ),
    pool.query<{ transaction_id: string; network_id: string; status: TxStatus; created_at: Date }>(
      `select c.transaction_id, c.network_id, t.status, c.created_at
         from app_download_reward_claims c
         join transactions t on t.id = c.transaction_id
        where c.customer_id = $1`,
      [customerId],
    ),
  ]);
  const install = installation.rows[0];
  const row = claim.rows[0];
  return {
    campaign,
    claimedCount: stats.claimed,
    installVerifiedAt: install?.verified_at.toISOString() ?? null,
    hasQualifyingPurchase: purchase.rows[0]?.eligible ?? false,
    registeredPhone: customer.rows[0]?.phone ?? null,
    claim: row
      ? {
          transactionId: row.transaction_id,
          networkId: row.network_id,
          status: row.status,
          createdAt: row.created_at.toISOString(),
        }
      : null,
  };
}

export async function recordAppDownloadRewardInstallation(
  customerId: string,
  appId: string,
  campaignStartsAt: string,
): Promise<void> {
  await getPool().query(
    `insert into app_download_reward_installs (customer_id, app_id)
     values ($1, $2)
     on conflict (customer_id) do update
       set app_id = excluded.app_id,
           verified_at = case
             when app_download_reward_installs.verified_at < $3::timestamptz then now()
             else app_download_reward_installs.verified_at
           end`,
    [customerId, appId, campaignStartsAt],
  );
}

export type RewardClaimReservation =
  | { kind: "reserved"; transactionId: string }
  | { kind: "existing"; transactionId: string; status: TxStatus }
  | { kind: "inactive" }
  | { kind: "cap_reached" }
  | { kind: "already_claimed" };

export async function reserveAppDownloadRewardClaim(input: {
  customerId: string;
  transactionId: string;
  networkId: string;
  plan: AppDownloadRewardPlan;
  phone: string;
}): Promise<RewardClaimReservation> {
  const pool = getPool();
  const client = await pool.connect();
  let inserted = false;
  try {
    await client.query("begin");
    const settings = await client.query<{
      enabled: boolean;
      claim_cap: number;
      starts_at: Date | null;
      duration_days: number;
    }>(
      `select enabled, claim_cap, starts_at, duration_days
         from app_download_reward_settings
        where id = 'main'
        for update`,
    );
    const campaign = settings.rows[0];
    if (
      !campaign?.enabled ||
      !campaign.starts_at ||
      Date.now() >= campaign.starts_at.getTime() + campaign.duration_days * 86_400_000
    ) {
      await client.query("rollback");
      return { kind: "inactive" };
    }

    const eligibility = await client.query<{ eligible: boolean }>(
      `select exists (
         select 1
           from app_download_reward_installs i
           join transactions t on t.customer_id = i.customer_id
          where i.customer_id = $1
            and i.verified_at >= $2
            and t.platform = 'app'
            and t.service in ('airtime', 'data', 'cable', 'electricity')
            and t.status = 'success'
            and t.created_at > i.verified_at
       ) as eligible`,
      [input.customerId, campaign.starts_at],
    );
    if (!eligibility.rows[0]?.eligible) {
      await client.query("rollback");
      return { kind: "already_claimed" };
    }

    const existing = await client.query<{ transaction_id: string; status: TxStatus }>(
      `select c.transaction_id, t.status
         from app_download_reward_claims c
         join transactions t on t.id = c.transaction_id
        where c.customer_id = $1
        for update of c`,
      [input.customerId],
    );
    const prior = existing.rows[0];
    if (prior && prior.status !== "failed") {
      await client.query("commit");
      return { kind: "existing", transactionId: prior.transaction_id, status: prior.status };
    }

    if (!prior) {
      const count = await client.query<{ count: string }>(
        `select count(*)::text as count
           from app_download_reward_claims c
           join transactions t on t.id = c.transaction_id
          where t.status in ('pending', 'success')`,
      );
      if (Number(count.rows[0]?.count ?? 0) >= campaign.claim_cap) {
        await client.query("rollback");
        return { kind: "cap_reached" };
      }
    }

    await client.query(
      `insert into transactions
         (id, customer_id, service, title, detail, amount, cost, network_id, plan_id, provider_id, phone, platform)
       values ($1, $2, 'data', $3, $4, 0, $5, $6, $7, $8, $9, 'app')`,
      [
        input.transactionId,
        input.customerId,
        `1GB ${input.plan.networkName} app download reward`,
        input.phone,
        input.plan.cost,
        input.plan.networkId,
        input.plan.id,
        input.plan.providerId,
        input.phone,
      ],
    );
    if (prior) {
      await client.query(
        `update app_download_reward_claims
            set transaction_id = $2, network_id = $3, created_at = now()
          where customer_id = $1`,
        [input.customerId, input.transactionId, input.networkId],
      );
    } else {
      await client.query(
        `insert into app_download_reward_claims (customer_id, transaction_id, network_id)
         values ($1, $2, $3)`,
        [input.customerId, input.transactionId, input.networkId],
      );
    }
    await client.query("commit");
    inserted = true;
  } catch (error) {
    await client.query("rollback").catch((rollbackError: unknown) => {
      console.error("[app-download-reward] Could not roll back claim reservation", rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }

  if (inserted) {
    void recordActivity({
      category: "customer",
      customerId: input.customerId,
      event: "purchase.started",
      summary: "Started 1GB app download reward delivery",
      meta: { platform: "app" },
    });
  }
  return { kind: "reserved", transactionId: input.transactionId };
}

export async function saveAppDownloadRewardSettings(input: {
  enabled: boolean;
  claimCap: number;
  durationDays: number;
}): Promise<void> {
  await getPool().query(
    `update app_download_reward_settings
        set enabled = $1,
            claim_cap = $2,
            duration_days = $3,
            starts_at = case when $1 and not enabled then now() else starts_at end,
            updated_at = now()
      where id = 'main'`,
    [input.enabled, input.claimCap, input.durationDays],
  );
}

export function newAppDownloadRewardTransactionId(): string {
  return randomUUID();
}
