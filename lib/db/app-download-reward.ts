import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { recordActivity } from "@/lib/db/activity";
import { changeCashbackBalance } from "@/lib/db/cashback";
import { changeWalletBalance } from "@/lib/db/wallet";
import type { TxStatus } from "@/lib/dashboard-data";

export type AppDownloadRewardSettings = {
  enabled: boolean;
  claimCap: number;
  durationDays: number;
  rewardType: "cashback" | "wallet" | "airtime" | "data";
  rewardValue: number;
  rewardPercentage: boolean;
  dataSizeMb: number;
  minimumPurchase: number;
  scheduledStartsAt: string | null;
  scheduledEndsAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
};

export type AppDownloadRewardNetwork = { id: string; name: string; rewardLabel?: string };
export type AppDownloadRewardDataPlanOption = {
  networkId: string;
  networkName: string;
  planId: string;
  label: string;
};
export type AppDownloadRewardDataOverride = { networkId: string; planId: string };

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
  transactionId: string | null;
  networkId: string | null;
  rewardType: AppDownloadRewardSettings["rewardType"];
  amount: number | null;
  status: TxStatus;
  createdAt: string;
};

export type AppDownloadRewardEligibility = {
  campaign: AppDownloadRewardSettings;
  claimedCount: number;
  installVerifiedAt: string | null;
  hasQualifyingPurchase: boolean;
  qualifyingPurchaseAmount: number | null;
  registeredPhone: string | null;
  claim: AppDownloadRewardClaim | null;
};

export async function getAppDownloadRewardSettings(): Promise<AppDownloadRewardSettings> {
  const { rows } = await getPool().query<{
    enabled: boolean;
    claim_cap: number;
    duration_days: number;
    reward_type: AppDownloadRewardSettings["rewardType"];
    reward_value: string;
    reward_percentage: boolean;
    data_size_mb: number;
    minimum_purchase: string;
    scheduled_starts_at: Date | null;
    scheduled_ends_at: Date | null;
    starts_at: Date | null;
    ends_at: Date | null;
  }>(
    `select enabled, claim_cap, duration_days, reward_type, reward_value::text,
            reward_percentage, data_size_mb, minimum_purchase::text,
            scheduled_starts_at, scheduled_ends_at,
            coalesce(scheduled_starts_at, starts_at) as starts_at,
            coalesce(
              scheduled_ends_at,
              coalesce(scheduled_starts_at, starts_at) + make_interval(days => duration_days)
            ) as ends_at
       from app_download_reward_settings
      where id = 'main'`,
  );
  const row = rows[0];
  if (!row) throw new Error("App download reward settings are missing; run database migrations.");
  return {
    enabled: row.enabled,
    claimCap: row.claim_cap,
    durationDays: row.duration_days,
    rewardType: row.reward_type,
    rewardValue: Number(row.reward_value),
    rewardPercentage: row.reward_percentage,
    dataSizeMb: row.data_size_mb,
    minimumPurchase: Number(row.minimum_purchase),
    scheduledStartsAt: row.scheduled_starts_at?.toISOString() ?? null,
    scheduledEndsAt: row.scheduled_ends_at?.toISOString() ?? null,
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
          left join transactions t on t.id = c.transaction_id
         where coalesce(t.status, c.status) in ('pending', 'success'))::text as claimed`,
  );
  return { verified: Number(rows[0]?.verified ?? 0), claimed: Number(rows[0]?.claimed ?? 0) };
}

export async function getAppDownloadRewardNetworks(): Promise<AppDownloadRewardNetwork[]> {
  const campaign = await getAppDownloadRewardSettings();
  if (campaign.rewardType === "airtime") {
    const { rows } = await getPool().query<AppDownloadRewardNetwork>(
      `select distinct n.id, n.name
         from networks n
         join network_data_types nt on nt.network_id = n.id and nt.enabled
         join data_types dt on dt.id = nt.type_id and dt.service = 'airtime'
         join airtime_discounts d on d.network_id = n.id and d.type_id = dt.id and d.active
                                   and d.min_amount <= $1 and d.max_amount >= $1
        where n.enabled
          and exists (
            select 1 from providers pr
            join provider_endpoints e on e.provider_id = pr.id and e.service = 'airtime' and e.active
            where pr.enabled and (d.provider_id is null or pr.id = d.provider_id))
        order by n.name`,
      [campaign.rewardValue],
    );
    return rows;
  }
  if (campaign.rewardType !== "data") return [];
  const { rows } = await getPool().query<{ id: string; name: string; size: string }>(
    `select distinct on (n.id) n.id, n.name, p.size
       from networks n
       join data_plans p on p.network_id = n.id and p.active
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where n.enabled
        and (
          p.id = (select plan_id from app_download_reward_data_overrides where network_id = n.id)
          or (
            not exists (select 1 from app_download_reward_data_overrides where network_id = n.id)
            and (case when p.unit = 'gb' then p.volume * 1024 else p.volume end) = $1
          )
        )
        and exists (
          select 1
            from providers pr
            join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
           where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by n.id, p.cost`,
    [campaign.dataSizeMb],
  );
  return rows.map((row) => ({ id: row.id, name: row.name, rewardLabel: row.size }));
}

export async function getAppDownloadRewardDataPlanOptions(): Promise<AppDownloadRewardDataPlanOption[]> {
  const { rows } = await getPool().query<{
    network_id: string;
    network_name: string;
    plan_id: string;
    size: string;
    validity: string;
    type_label: string;
  }>(
    `select n.id as network_id, n.name as network_name, p.id as plan_id,
            p.size, p.validity, dt.label as type_label
       from data_plans p
       join networks n on n.id = p.network_id and n.enabled
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where p.active
        and exists (
          select 1 from providers pr
          join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
          where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by n.name, case when p.unit = 'gb' then p.volume * 1024 else p.volume end, p.price`,
  );
  return rows.map((row) => ({
    networkId: row.network_id,
    networkName: row.network_name,
    planId: row.plan_id,
    label: `${row.size} · ${row.validity} · ${row.type_label}`,
  }));
}

export async function getAppDownloadRewardDataOverrides(): Promise<AppDownloadRewardDataOverride[]> {
  const { rows } = await getPool().query<AppDownloadRewardDataOverride>(
    "select network_id as \"networkId\", plan_id as \"planId\" from app_download_reward_data_overrides order by network_id",
  );
  return rows;
}

export async function getAppDownloadRewardPlan(
  networkId: string,
  dataSizeMb = 1024,
): Promise<AppDownloadRewardPlan | null> {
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
        and (
          p.id = (select plan_id from app_download_reward_data_overrides where network_id = $1)
          or (
            not exists (select 1 from app_download_reward_data_overrides where network_id = $1)
            and (case when p.unit = 'gb' then p.volume * 1024 else p.volume end) = $2
          )
        )
        and exists (
          select 1
            from providers pr
            join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
           where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by p.cost, p.price
      limit 1`,
    [networkId, dataSizeMb],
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

export async function getAppDownloadRewardAirtime(networkId: string, amount: number): Promise<{
  networkId: string;
  networkName: string;
  typeId: string;
  typeLabel: string;
  discount: number;
  providerId: string | null;
  providerDiscount: number | null;
} | null> {
  const { rows } = await getPool().query<{
    network_name: string;
    type_id: string;
    type_label: string;
    discount: string;
    provider_id: string | null;
    provider_discount: string | null;
  }>(
    `select n.name as network_name, dt.id as type_id, dt.label as type_label,
            d.discount::text, d.provider_id, d.provider_discount::text
       from networks n
       join network_data_types nt on nt.network_id = n.id and nt.enabled
       join data_types dt on dt.id = nt.type_id and dt.service = 'airtime'
       join airtime_discounts d on d.network_id = n.id and d.type_id = dt.id and d.active
                                  and d.min_amount <= $2 and d.max_amount >= $2
      where n.id = $1 and n.enabled
        and exists (
          select 1 from providers pr
          join provider_endpoints e on e.provider_id = pr.id and e.service = 'airtime' and e.active
          where pr.enabled and (d.provider_id is null or pr.id = d.provider_id))
      order by dt.created_at, d.discount desc
      limit 1`,
    [networkId, amount],
  );
  const row = rows[0];
  return row
    ? {
        networkId,
        networkName: row.network_name,
        typeId: row.type_id,
        typeLabel: row.type_label,
        discount: Number(row.discount),
        providerId: row.provider_id,
        providerDiscount: row.provider_discount === null ? null : Number(row.provider_discount),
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
    pool.query<{ amount: string }>(
      `select t.amount::text
         from transactions t
         join app_download_reward_installs i on i.customer_id = t.customer_id
        where t.customer_id = $1
          and t.platform = 'app'
          and t.service in ('airtime', 'data', 'cable', 'electricity')
          and t.status = 'success'
          and t.created_at > i.verified_at
          and t.amount > 0
          and t.amount >= (select minimum_purchase from app_download_reward_settings where id = 'main')
        order by t.created_at
        limit 1`,
      [customerId],
    ),
    pool.query<{
      transaction_id: string | null;
      network_id: string | null;
      reward_type: AppDownloadRewardSettings["rewardType"];
      amount_kobo: string | null;
      status: TxStatus;
      created_at: Date;
    }>(
      `select c.transaction_id, c.network_id, c.reward_type, c.amount_kobo::text,
              coalesce(t.status, c.status) as status, c.created_at
         from app_download_reward_claims c
         left join transactions t on t.id = c.transaction_id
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
    hasQualifyingPurchase: !!purchase.rows[0],
    qualifyingPurchaseAmount: purchase.rows[0] ? Number(purchase.rows[0].amount) : null,
    registeredPhone: customer.rows[0]?.phone ?? null,
    claim: row
      ? {
          transactionId: row.transaction_id,
          networkId: row.network_id,
          rewardType: row.reward_type,
          amount: row.amount_kobo === null ? null : Number(row.amount_kobo) / 100,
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
  service: "airtime" | "data";
  title: string;
  cost: number | null;
  networkId: string;
  planId: string | null;
  providerId: string | null;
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
      scheduled_starts_at: Date | null;
      scheduled_ends_at: Date | null;
      duration_days: number;
      reward_type: AppDownloadRewardSettings["rewardType"];
      minimum_purchase: string;
    }>(
      `select enabled, claim_cap, starts_at, scheduled_starts_at, scheduled_ends_at,
              duration_days, reward_type, minimum_purchase::text
         from app_download_reward_settings
        where id = 'main'
        for update`,
    );
    const campaign = settings.rows[0];
    const campaignStartsAt = campaign?.scheduled_starts_at ?? campaign?.starts_at ?? null;
    const campaignEndsAt =
      campaign?.scheduled_ends_at ??
      (campaignStartsAt
        ? new Date(campaignStartsAt.getTime() + campaign.duration_days * 86_400_000)
        : null);
    if (
      !campaign?.enabled ||
      !campaignStartsAt ||
      !campaignEndsAt ||
      campaign.reward_type !== input.service ||
      Date.now() < campaignStartsAt.getTime() ||
      Date.now() >= campaignEndsAt.getTime()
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
            and t.amount > 0
            and t.amount >= $3
       ) as eligible`,
      [input.customerId, campaignStartsAt, campaign.minimum_purchase],
    );
    if (!eligibility.rows[0]?.eligible) {
      await client.query("rollback");
      return { kind: "already_claimed" };
    }

    const existing = await client.query<{ transaction_id: string | null; status: TxStatus }>(
      `select c.transaction_id, coalesce(t.status, c.status) as status
         from app_download_reward_claims c
         left join transactions t on t.id = c.transaction_id
        where c.customer_id = $1
        for update of c`,
      [input.customerId],
    );
    const prior = existing.rows[0];
    if (prior && prior.status !== "failed") {
      await client.query("commit");
      if (prior.transaction_id) {
        return { kind: "existing", transactionId: prior.transaction_id, status: prior.status };
      }
      await client.query("rollback");
      return { kind: "already_claimed" };
    }

    if (!prior) {
      const count = await client.query<{ count: string }>(
        `select count(*)::text as count
           from app_download_reward_claims c
           left join transactions t on t.id = c.transaction_id
          where coalesce(t.status, c.status) in ('pending', 'success')`,
      );
      if (Number(count.rows[0]?.count ?? 0) >= campaign.claim_cap) {
        await client.query("rollback");
        return { kind: "cap_reached" };
      }
    }

    await client.query(
      `insert into transactions
         (id, customer_id, service, title, detail, amount, cost, network_id, plan_id, provider_id, phone, platform)
       values ($1, $2, $3, $4, $5, 0, $6, $7, $8, $9, $10, 'app')`,
      [
        input.transactionId,
        input.customerId,
        input.service,
        input.title,
        input.phone,
        input.cost,
        input.networkId,
        input.planId,
        input.providerId,
        input.phone,
      ],
    );
    if (prior) {
      await client.query(
        `update app_download_reward_claims
            set claim_reference = $2, transaction_id = $2, network_id = $3,
                reward_type = $4, amount_kobo = null, status = 'pending', created_at = now()
          where customer_id = $1`,
        [input.customerId, input.transactionId, input.networkId, input.service],
      );
    } else {
      await client.query(
        `insert into app_download_reward_claims
           (customer_id, claim_reference, transaction_id, network_id, reward_type, status)
         values ($1, $2, $2, $3, $4, 'pending')`,
        [input.customerId, input.transactionId, input.networkId, input.service],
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
      summary: `Started app ${input.service} reward delivery`,
      meta: { platform: "app" },
    });
  }
  return { kind: "reserved", transactionId: input.transactionId };
}

export async function claimAppDownloadCashReward(customerId: string): Promise<
  | { kind: "claimed"; rewardType: "cashback" | "wallet"; amount: number; status: "success" }
  | { kind: "existing"; rewardType: "cashback" | "wallet"; amount: number; status: TxStatus }
  | { kind: "inactive" }
  | { kind: "ineligible" }
  | { kind: "cap_reached" }
  | { kind: "wrong_reward" }
  | { kind: "already_claimed" }
> {
  const client = await getPool().connect();
  let claimReference: string;
  let rewardType: "cashback" | "wallet";
  let amountKobo: number;
  let isExisting = false;
  try {
    await client.query("begin");
    const settings = await client.query<{
      enabled: boolean;
      claim_cap: number;
      starts_at: Date | null;
      scheduled_starts_at: Date | null;
      scheduled_ends_at: Date | null;
      duration_days: number;
      reward_type: string;
      reward_value: string;
      reward_percentage: boolean;
      minimum_purchase: string;
    }>(
      `select enabled, claim_cap, starts_at, scheduled_starts_at, scheduled_ends_at,
              duration_days, reward_type, reward_value::text, reward_percentage,
              minimum_purchase::text
         from app_download_reward_settings
        where id = 'main'
        for update`,
    );
    const campaign = settings.rows[0];
    const campaignStartsAt = campaign?.scheduled_starts_at ?? campaign?.starts_at ?? null;
    const campaignEndsAt =
      campaign?.scheduled_ends_at ??
      (campaignStartsAt
        ? new Date(campaignStartsAt.getTime() + campaign.duration_days * 86_400_000)
        : null);
    if (
      !campaign?.enabled ||
      !campaignStartsAt ||
      !campaignEndsAt ||
      Date.now() < campaignStartsAt.getTime() ||
      Date.now() >= campaignEndsAt.getTime()
    ) {
      await client.query("rollback");
      return { kind: "inactive" };
    }
    if (campaign.reward_type !== "cashback" && campaign.reward_type !== "wallet") {
      await client.query("rollback");
      return { kind: "wrong_reward" };
    }
    rewardType = campaign.reward_type;

    const eligible = await client.query<{ amount: string }>(
      `select t.amount::text
         from transactions t
         join app_download_reward_installs i on i.customer_id = t.customer_id
        where t.customer_id = $1 and i.verified_at >= $2
          and t.platform = 'app'
          and t.service in ('airtime', 'data', 'cable', 'electricity')
          and t.status = 'success' and t.created_at > i.verified_at
          and t.amount > 0
          and t.amount >= $3
        order by t.created_at limit 1`,
      [customerId, campaignStartsAt, campaign.minimum_purchase],
    );
    if (!eligible.rows[0]) {
      await client.query("rollback");
      return { kind: "ineligible" };
    }

    const priorResult = await client.query<{
      claim_reference: string;
      amount_kobo: string | null;
      reward_type: AppDownloadRewardSettings["rewardType"];
      status: TxStatus;
    }>(
      `select c.claim_reference, c.amount_kobo::text, c.reward_type,
              coalesce(t.status, c.status) as status
         from app_download_reward_claims c
         left join transactions t on t.id = c.transaction_id
        where c.customer_id = $1
        for update of c`,
      [customerId],
    );
    const prior = priorResult.rows[0];
    if (prior?.status === "success") {
      await client.query("commit");
      if (prior.reward_type !== "cashback" && prior.reward_type !== "wallet") {
        return { kind: "already_claimed" };
      }
      return {
        kind: "existing",
        rewardType: prior.reward_type,
        amount: Number(prior.amount_kobo ?? 0) / 100,
        status: "success",
      };
    }
    if (prior?.status === "pending" && prior.reward_type !== rewardType) {
      await client.query("rollback");
      return { kind: "already_claimed" };
    }
    isExisting = !!prior && prior.status === "pending";
    if (isExisting) {
      claimReference = prior.claim_reference;
      amountKobo = Number(prior.amount_kobo);
    } else {
      const count = await client.query<{ count: string }>(
        `select count(*)::text as count
           from app_download_reward_claims c
           left join transactions t on t.id = c.transaction_id
          where coalesce(t.status, c.status) in ('pending', 'success')`,
      );
      if (Number(count.rows[0]?.count ?? 0) >= campaign.claim_cap) {
        await client.query("rollback");
        return { kind: "cap_reached" };
      }
      const baseKobo = Math.round(Number(eligible.rows[0].amount) * 100);
      amountKobo = campaign.reward_percentage
        ? Math.round((baseKobo * Number(campaign.reward_value)) / 100)
        : Math.round(Number(campaign.reward_value) * 100);
      if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
        throw new Error("Calculated app reward is not a valid amount.");
      }
      claimReference = randomUUID();
      await client.query(
        `insert into app_download_reward_claims
           (customer_id, claim_reference, reward_type, amount_kobo, status)
         values ($1, $2, $3, $4, 'pending')
         on conflict (customer_id) do update
           set claim_reference = excluded.claim_reference,
               transaction_id = null, network_id = null,
               reward_type = excluded.reward_type,
               amount_kobo = excluded.amount_kobo,
               status = 'pending', created_at = now()`,
        [customerId, claimReference, rewardType, amountKobo],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch((rollbackError: unknown) => {
      console.error("[app-download-reward] Could not roll back cash reward", rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }

  const amount = amountKobo / 100;
  if (rewardType === "cashback") {
    await changeCashbackBalance({
      customerId,
      amountKobo,
      reference: `app_reward:${claimReference}`,
      direction: "credit",
      source: "app_reward",
      note: "App reward campaign",
    });
  } else {
    await changeWalletBalance({
      customerId,
      amountKobo,
      reference: `app_reward:${claimReference}`,
      direction: "credit",
      source: "app_reward",
    });
    await getPool().query(
      `insert into transactions
         (id, customer_id, service, title, detail, amount, direction, status, platform)
       values ($1, $2, 'wallet', 'App reward', 'Reward campaign wallet credit', $3, 'credit', 'success', 'app')
       on conflict (id) do nothing`,
      [claimReference, customerId, amount],
    );
    await getPool().query(
      `update app_download_reward_claims
          set transaction_id = $2
        where customer_id = $1 and claim_reference = $2`,
      [customerId, claimReference],
    );
  }
  await getPool().query(
    `update app_download_reward_claims
        set status = 'success'
      where customer_id = $1 and claim_reference = $2`,
    [customerId, claimReference],
  );
  if (!isExisting) {
    void recordActivity({
      category: "customer",
      customerId,
      event: "reward.claimed",
      summary: `Claimed app ${rewardType} reward`,
      meta: { rewardType, amount },
    });
  }
  return { kind: "claimed", rewardType, amount, status: "success" };
}

export async function saveAppDownloadRewardSettings(input: {
  enabled: boolean;
  claimCap: number;
  durationDays: number;
  rewardType: AppDownloadRewardSettings["rewardType"];
  rewardValue: number;
  rewardPercentage: boolean;
  dataSizeMb: number;
  minimumPurchase: number;
  scheduledStartsAt: string | null;
  scheduledEndsAt: string | null;
  dataOverrides: AppDownloadRewardDataOverride[];
}): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query(
      `update app_download_reward_settings
          set enabled = $1,
              claim_cap = $2,
              duration_days = $3,
              reward_type = $4,
              reward_value = $5,
              reward_percentage = $6,
              data_size_mb = $7,
              scheduled_starts_at = $8::timestamptz,
              scheduled_ends_at = $9::timestamptz,
              minimum_purchase = $10,
              starts_at = case
                when $1 and not enabled then coalesce($8::timestamptz, now())
                else starts_at
              end,
              updated_at = now()
        where id = 'main'`,
      [
        input.enabled,
        input.claimCap,
        input.durationDays,
        input.rewardType,
        input.rewardValue,
        input.rewardPercentage,
        input.dataSizeMb,
        input.scheduledStartsAt,
        input.scheduledEndsAt,
        input.minimumPurchase,
      ],
    );
    await client.query("delete from app_download_reward_data_overrides");
    if (input.rewardType === "data") {
      for (const override of input.dataOverrides) {
        const valid = await client.query<{ id: string }>(
          `select p.id
             from data_plans p
             join networks n on n.id = p.network_id and n.enabled
             join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
             join data_types dt on dt.id = p.type_id and dt.service = 'data'
            where p.id = $1 and p.network_id = $2 and p.active
              and exists (
                select 1 from providers pr
                join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
                where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
            limit 1`,
          [override.planId, override.networkId],
        );
        if (!valid.rows[0]) {
          throw new Error("An app reward data override must refer to an active plan for the selected network.");
        }
        await client.query(
          `insert into app_download_reward_data_overrides (network_id, plan_id)
           values ($1, $2)`,
          [override.networkId, override.planId],
        );
      }
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch((rollbackError: unknown) => {
      console.error("[app-download-reward] Could not roll back campaign settings", rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
}

export function newAppDownloadRewardTransactionId(): string {
  return randomUUID();
}
