import "server-only";
import type { PoolClient } from "pg";
import { getPool } from "@/lib/db";
import { milestoneProgress, type MilestoneProgress, type ReferralMilestoneSettings } from "@/lib/admin/referral-milestone";
import type { TransactionPlatform } from "@/lib/transaction-platform";

const MB = "(case when p.unit = 'gb' then p.volume * 1024 else p.volume end)";
const HAS_PROVIDER = `exists (
  select 1 from providers pr
  join provider_endpoints e on e.provider_id = pr.id and e.service = 'data' and e.active
  where pr.enabled and (p.provider_id is null or pr.id = p.provider_id))`;

type SettingsRow = {
  enabled: boolean;
  required_referrals: number;
  data_size_mb: number;
  repeatable: boolean;
  total_cap: number | null;
};

const toSettings = (row: SettingsRow): ReferralMilestoneSettings => ({
  enabled: row.enabled,
  requiredReferrals: row.required_referrals,
  dataSizeMb: row.data_size_mb,
  repeatable: row.repeatable,
  totalCap: row.total_cap,
});

export async function getMilestoneSettings(): Promise<ReferralMilestoneSettings> {
  const { rows } = await getPool().query<SettingsRow>(
    "select enabled, required_referrals, data_size_mb, repeatable, total_cap from referral_milestone_settings where id = 'main'",
  );
  if (!rows[0]) throw new Error("Referral milestone settings are missing; run database migrations.");
  return toSettings(rows[0]);
}

export async function saveMilestoneSettings(settings: ReferralMilestoneSettings): Promise<void> {
  await getPool().query(
    `update referral_milestone_settings
        set enabled=$1, required_referrals=$2, data_size_mb=$3, repeatable=$4, total_cap=$5, updated_at=now()
      where id='main'`,
    [settings.enabled, settings.requiredReferrals, settings.dataSizeMb, settings.repeatable, settings.totalCap],
  );
}

type Q = Pick<PoolClient, "query">;
async function counts(queryable: Q, customerId: string) {
  const [ref, claimed] = await Promise.all([
    queryable.query<{ n: number }>(
      "select count(*)::int as n from referrals where referrer_id = $1 and status = 'rewarded'",
      [customerId],
    ),
    queryable.query<{ n: number }>(
      `select count(*)::int as n
         from referral_milestone_claims c
         join transactions t on t.id = c.transaction_id
        where c.customer_id = $1 and t.status in ('pending', 'success')`,
      [customerId],
    ),
  ]);
  return { rewarded: ref.rows[0].n, claimed: claimed.rows[0].n };
}

export type MilestoneNetwork = { id: string; name: string };
export type MilestoneView = {
  settings: ReferralMilestoneSettings;
  progress: MilestoneProgress;
  networks: MilestoneNetwork[];
};

export async function getMilestoneNetworks(sizeMb: number): Promise<MilestoneNetwork[]> {
  const { rows } = await getPool().query<MilestoneNetwork>(
    `select distinct n.id, n.name
       from networks n
       join data_plans p on p.network_id = n.id and p.active
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where n.enabled and ${MB} = $1 and ${HAS_PROVIDER}
      order by n.name`,
    [sizeMb],
  );
  return rows;
}

export async function getMilestoneView(customerId: string): Promise<MilestoneView> {
  const settings = await getMilestoneSettings();
  const { rewarded, claimed } = await counts(getPool(), customerId);
  return {
    settings,
    progress: milestoneProgress(settings, rewarded, claimed),
    networks: settings.enabled ? await getMilestoneNetworks(settings.dataSizeMb) : [],
  };
}

export type MilestonePlan = {
  id: string;
  networkId: string;
  networkName: string;
  size: string;
  cost: number;
  providerId: string | null;
  providerPlanId: string;
};

export async function getMilestonePlan(networkId: string, sizeMb: number): Promise<MilestonePlan | null> {
  const { rows } = await getPool().query<{
    id: string;
    network_id: string;
    network_name: string;
    size: string;
    cost: string;
    provider_id: string | null;
    provider_plan_id: string;
  }>(
    `select p.id, p.network_id, n.name as network_name, p.size, p.cost, p.provider_id, p.provider_plan_id
       from data_plans p
       join networks n on n.id = p.network_id and n.enabled
       join network_data_types nt on nt.network_id = p.network_id and nt.type_id = p.type_id and nt.enabled
       join data_types dt on dt.id = p.type_id and dt.service = 'data'
      where p.network_id = $1 and p.active and ${MB} = $2 and ${HAS_PROVIDER}
      order by p.cost, p.price
      limit 1`,
    [networkId, sizeMb],
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        networkId: row.network_id,
        networkName: row.network_name,
        size: row.size,
        cost: Number(row.cost),
        providerId: row.provider_id,
        providerPlanId: row.provider_plan_id,
      }
    : null;
}

export type MilestoneReservation =
  | { kind: "reserved" }
  | { kind: "disabled" }
  | { kind: "blocked" }
  | { kind: "pending" }
  | { kind: "cap_reached" }
  | { kind: "unavailable"; toNext: number };

export async function reserveMilestoneClaim(input: {
  customerId: string;
  transactionId: string;
  plan: MilestonePlan;
  providerId: string;
  phone: string;
  platform: TransactionPlatform;
}): Promise<MilestoneReservation> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const customer = await client.query<{ status: string }>(
      "select status from customers where id=$1 for update",
      [input.customerId],
    );
    if (customer.rows[0]?.status !== "active") {
      await client.query("rollback");
      return { kind: "blocked" };
    }
    const settingsRows = await client.query<SettingsRow>(
      "select enabled, required_referrals, data_size_mb, repeatable, total_cap from referral_milestone_settings where id='main'",
    );
    const settings = settingsRows.rows[0];
    if (!settings?.enabled) {
      await client.query("rollback");
      return { kind: "disabled" };
    }
    const open = await client.query(
      `select 1
         from referral_milestone_claims c
         join transactions t on t.id=c.transaction_id
        where c.customer_id=$1 and t.status='pending'`,
      [input.customerId],
    );
    if (open.rowCount) {
      await client.query("rollback");
      return { kind: "pending" };
    }
    const { rewarded, claimed } = await counts(client, input.customerId);
    const progress = milestoneProgress(toSettings(settings), rewarded, claimed);
    if (progress.available < 1) {
      await client.query("rollback");
      return { kind: "unavailable", toNext: progress.toNext };
    }
    if (settings.total_cap !== null) {
      const total = await client.query<{ n: number }>(
        `select count(*)::int as n
           from referral_milestone_claims c
           join transactions t on t.id=c.transaction_id
          where t.status in ('pending','success')`,
      );
      if (total.rows[0].n >= settings.total_cap) {
        await client.query("rollback");
        return { kind: "cap_reached" };
      }
    }
    await client.query(
      `insert into transactions
         (id,customer_id,service,title,detail,amount,cost,network_id,plan_id,provider_id,phone,platform)
       values ($1,$2,'data',$3,$4,0,$5,$6,$7,$8,$4,$9)`,
      [
        input.transactionId,
        input.customerId,
        `${input.plan.size} ${input.plan.networkName} referral reward`,
        input.phone,
        input.plan.cost,
        input.plan.networkId,
        input.plan.id,
        input.providerId,
        input.platform,
      ],
    );
    const sequence = await client.query<{ next: number }>(
      "select coalesce(max(sequence),0)+1 as next from referral_milestone_claims where customer_id=$1",
      [input.customerId],
    );
    await client.query(
      `insert into referral_milestone_claims
         (customer_id,sequence,transaction_id,network_id)
       values ($1,$2,$3,$4)`,
      [input.customerId, sequence.rows[0].next, input.transactionId, input.plan.networkId],
    );
    await client.query("commit");
    return { kind: "reserved" };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
