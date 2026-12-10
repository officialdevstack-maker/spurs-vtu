import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { finishTransaction } from "@/lib/db/transactions";
import { switchProvider, planAlternates, recordAttempt, type Route } from "@/lib/db/failover";
import { pickDataProvider } from "@/lib/db/data-purchase";
import { groupPhone, normalizePhone, PHONE_PATTERN } from "@/lib/phone";
import { callProviderEndpoint, NotSentError } from "@/lib/providers/call";
import { interpretProviderResponse } from "@/lib/providers/result";
import type { Vars } from "@/lib/providers/fill";
import { milestoneProgress, type ReferralMilestoneSettings, type MilestoneProgress } from "@/lib/admin/referral-milestone";

export type ClaimResult = { ok: true; message: string; transactionId?: string } | { ok: false; error: string };

export type MilestoneDataPlanOption = {
  networkId: string;
  networkName: string;
  planId: string;
  label: string;
};

export type MilestoneDataOverride = { networkId: string; planId: string };
export type MilestoneNetwork = { id: string; name: string; rewardLabel?: string };

type SettingsRow = {
  enabled: boolean;
  required_referrals: number;
  data_size_mb: number;
  repeatable: boolean;
  total_cap: number | null;
};

export async function getMilestoneSettings(): Promise<ReferralMilestoneSettings> {
  const { rows } = await getPool().query<SettingsRow>(
    `select enabled, required_referrals, data_size_mb, repeatable, total_cap
       from referral_milestone_settings
      where id = 'main'`,
  );
  const row = rows[0];
  return row
    ? {
        enabled: row.enabled,
        requiredReferrals: row.required_referrals,
        dataSizeMb: row.data_size_mb,
        repeatable: row.repeatable,
        totalCap: row.total_cap,
      }
    : { enabled: false, requiredReferrals: 5, dataSizeMb: 1024, repeatable: false, totalCap: null };
}

export async function saveMilestoneSettings(settings: ReferralMilestoneSettings, overrides: MilestoneDataOverride[] = []) {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query(
      `update referral_milestone_settings
          set enabled = $1, required_referrals = $2, data_size_mb = $3,
              repeatable = $4, total_cap = $5, updated_at = now()
        where id = 'main'`,
      [settings.enabled, settings.requiredReferrals, settings.dataSizeMb, settings.repeatable, settings.totalCap],
    );
    await client.query("delete from referral_milestone_data_overrides");
    for (const override of overrides) {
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
      if (!valid.rows[0]) throw new Error("A referral milestone plan must be active for the selected network.");
      await client.query(
        `insert into referral_milestone_data_overrides (network_id, plan_id)
         values ($1, $2)`,
        [override.networkId, override.planId],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function getMilestoneDataPlanOptions(): Promise<MilestoneDataPlanOption[]> {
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
      order by n.sort_order, n.name, p.cost`,
  );
  return rows.map((row) => ({
    networkId: row.network_id,
    networkName: row.network_name,
    planId: row.plan_id,
    label: `${row.size} · ${row.validity} · ${row.type_label}`,
  }));
}

export async function getMilestoneDataOverrides(): Promise<MilestoneDataOverride[]> {
  const { rows } = await getPool().query<MilestoneDataOverride>(
    `select network_id as "networkId", plan_id as "planId"
       from referral_milestone_data_overrides
      order by network_id`,
  );
  return rows;
}

export async function getMilestoneNetworks(): Promise<MilestoneNetwork[]> {
  const settings = await getMilestoneSettings();
  const { rows } = await getPool().query<{ id: string; name: string; size: string }>(
    `select distinct on (n.id) n.id, n.name, p.size
       from networks n
       join data_plans p on p.network_id = n.id and p.active
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where n.enabled
        and (
          p.id = (select plan_id from referral_milestone_data_overrides where network_id = n.id)
          or (
            not exists (select 1 from referral_milestone_data_overrides where network_id = n.id)
            and (case when p.unit = 'gb' then p.volume * 1024 else p.volume end) = $1
          )
        )
        and exists (
          select 1 from providers pr
          join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
          where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by n.id, p.cost`,
    [settings.dataSizeMb],
  );
  return rows.map((row) => ({ id: row.id, name: row.name, rewardLabel: row.size }));
}

export async function getMilestonePlan(networkId: string) {
  const settings = await getMilestoneSettings();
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
          p.id = (select plan_id from referral_milestone_data_overrides where network_id = $1)
          or (
            not exists (select 1 from referral_milestone_data_overrides where network_id = $1)
            and (case when p.unit = 'gb' then p.volume * 1024 else p.volume end) = $2
          )
        )
        and exists (
          select 1 from providers pr
          join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
          where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))
      order by p.cost, p.price
      limit 1`,
    [networkId, settings.dataSizeMb],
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

export async function getMilestoneProgress(customerId: string): Promise<{
  settings: ReferralMilestoneSettings;
  progress: MilestoneProgress;
}> {
  const settings = await getMilestoneSettings();
  const pool = getPool();
  const [ref, claims] = await Promise.all([
    pool.query<{ n: string }>(
      `select count(*)::text as n from referrals where referrer_id = $1 and status = 'rewarded'`,
      [customerId],
    ),
    pool.query<{ n: string }>(
      `select count(*)::text as n
         from referral_milestone_claims
        where customer_id = $1 and status <> 'failed'`,
      [customerId],
    ),
  ]);
  return {
    settings,
    progress: milestoneProgress(settings, Number(ref.rows[0]?.n ?? 0), Number(claims.rows[0]?.n ?? 0)),
  };
}

export async function claimMilestone(
  customerId: string,
  networkId: string,
  platform: "web" | "app" = "web",
): Promise<ClaimResult> {
  const pool = getPool();
  const client = await pool.connect();
  let reserved:
    | {
        transactionId: string;
        plan: Awaited<ReturnType<typeof getMilestonePlan>>;
        phone: string;
        sizeMb: number;
      }
    | null = null;
  try {
    await client.query("begin");
    await client.query(`select 1 from customers where id = $1 for update`, [customerId]);
    const customer = await client.query<{ phone: string | null }>(
      `select phone from customers where id = $1`,
      [customerId],
    );
    const rawPhone = customer.rows[0]?.phone ?? "";
    const phone = normalizePhone(rawPhone);
    if (!PHONE_PATTERN.test(phone)) {
      await client.query("rollback");
      return { ok: false, error: "Add a valid phone number to your profile before claiming." };
    }

    const settingsRows = await client.query<SettingsRow>(
      `select enabled, required_referrals, data_size_mb, repeatable, total_cap
         from referral_milestone_settings
        where id = 'main'
        for update`,
    );
    const settings = settingsRows.rows[0];
    if (!settings?.enabled) {
      await client.query("rollback");
      return { ok: false, error: "This reward is not available right now." };
    }

    const [rewarded, claimed, sequence] = await Promise.all([
      client.query<{ n: string }>(
        `select count(*)::text as n from referrals where referrer_id = $1 and status = 'rewarded'`,
        [customerId],
      ),
      client.query<{ n: string }>(
        `select count(*)::text as n from referral_milestone_claims
          where customer_id = $1 and status <> 'failed'`,
        [customerId],
      ),
      client.query<{ next: string }>(
        `select (coalesce(max(sequence), 0) + 1)::text as next
           from referral_milestone_claims
          where customer_id = $1`,
        [customerId],
      ),
    ]);
    const progress = milestoneProgress(
      { requiredReferrals: settings.required_referrals, repeatable: settings.repeatable },
      Number(rewarded.rows[0]?.n ?? 0),
      Number(claimed.rows[0]?.n ?? 0),
    );
    if (progress.available < 1) {
      await client.query("rollback");
      return progress.toNext > 0
        ? { ok: false, error: `Refer ${progress.toNext} more ${progress.toNext === 1 ? "person" : "people"} to unlock this reward.` }
        : { ok: false, error: "That reward has already been claimed." };
    }

    if (settings.total_cap !== null) {
      const total = await client.query<{ n: string }>(
        `select count(*)::text as n from referral_milestone_claims where status <> 'failed'`,
      );
      if (Number(total.rows[0]?.n ?? 0) >= settings.total_cap) {
        await client.query("rollback");
        return { ok: false, error: "This reward has run out." };
      }
    }

    const plan = await getMilestonePlan(networkId);
    if (!plan) {
      await client.query("rollback");
      return { ok: false, error: "No active data plan is available for that network." };
    }
    const providerId = await pickDataProvider(plan.providerId);
    if (!providerId) {
      await client.query("rollback");
      return { ok: false, error: "The reward cannot be delivered right now. Try again later." };
    }

    const transactionId = randomUUID();
    const claimId = randomUUID();
    await client.query(
      `insert into transactions
         (id, customer_id, service, title, detail, amount, cost, network_id, plan_id, provider_id, phone, platform)
       values ($1, $2, 'data', $3, $4, 0, $5, $6, $7, $8, $9, $10)`,
      [
        transactionId,
        customerId,
        `${plan.size} ${plan.networkName} referral milestone`,
        groupPhone(phone),
        plan.cost,
        plan.networkId,
        plan.id,
        providerId,
        phone,
        platform,
      ],
    );
    await client.query(
      `insert into referral_milestone_claims
         (id, customer_id, sequence, transaction_id, network_id, plan_id, data_size_mb, status)
       values ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
      [claimId, customerId, Number(sequence.rows[0]?.next ?? 1), transactionId, plan.networkId, plan.id, settings.data_size_mb],
    );
    await client.query("commit");
    reserved = {
      transactionId,
      plan: { ...plan, providerId },
      phone,
      sizeMb: settings.data_size_mb,
    };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  if (!reserved?.plan) throw new Error("Milestone claim reservation failed.");
  const plan = reserved.plan;
  const providerVars: Vars = {
    phone: reserved.phone,
    amount: plan.cost,
    network: plan.networkId,
    plan: plan.providerPlanId,
    reference: reserved.transactionId,
  };
  let routes: Route[] = [
    { providerId: plan.providerId!, vars: providerVars, cost: plan.cost },
    ...(await planAlternates("data", plan.id, plan.providerId!, providerVars)),
  ];

  let outcome: "success" | "failed" | "pending" = "pending";
  let providerResponse: string | undefined;
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index];
    if (index > 0) {
      try {
        await switchProvider(reserved.transactionId, route.providerId, route.cost);
      } catch (error) {
        console.error("[referral-milestone] Could not switch provider", reserved.transactionId, error);
        break;
      }
    }
    let httpStatus: number | null = null;
    try {
      const result = await callProviderEndpoint(route.providerId, "data", route.vars);
      httpStatus = result.status;
      outcome = interpretProviderResponse(result);
      providerResponse = typeof result.data === "string" ? result.data : JSON.stringify(result.data);
    } catch (error) {
      providerResponse = error instanceof Error ? error.message : "Provider call failed";
      outcome = error instanceof NotSentError ? "failed" : "pending";
      console.error("[referral-milestone] Provider call did not complete", reserved.transactionId, error);
    }
    await recordAttempt({
      transactionId: reserved.transactionId,
      attempt: index + 1,
      providerId: route.providerId,
      outcome: outcome === "failed" ? "failed" : outcome,
      httpStatus,
    }).catch((error) => console.error("[referral-milestone] Could not record provider attempt", error));
    if (outcome !== "failed") break;
  }

  await finishTransaction(reserved.transactionId, outcome, {
    reason: outcome === "failed" ? "The provider could not deliver the referral milestone reward." : undefined,
    response: providerResponse,
  });
  await pool.query(
    `update referral_milestone_claims
        set status = $2, updated_at = now()
      where transaction_id = $1`,
    [reserved.transactionId, outcome === "success" ? "delivered" : outcome === "failed" ? "failed" : "pending"],
  );

  const rewardLabel = reserved.sizeMb % 1024 === 0
    ? `${reserved.sizeMb / 1024}GB`
    : `${reserved.sizeMb}MB`;
  if (outcome === "success") {
    return { ok: true, transactionId: reserved.transactionId, message: `${rewardLabel} has been delivered to ${groupPhone(reserved.phone)}.` };
  }
  if (outcome === "pending") {
    return { ok: true, transactionId: reserved.transactionId, message: `Your ${rewardLabel} reward is being confirmed with the network.` };
  }
  return { ok: false, error: "We couldn't deliver the data. Try again shortly." };
}
