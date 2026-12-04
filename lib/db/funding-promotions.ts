import "server-only";
import type { PoolClient } from "pg";
import { getPool } from "@/lib/db";
import type {
  CustomerFundingPromo,
  FundingPromotion,
  FundingPromotionInput,
  FundingPromotionSettings,
  FundingPromoStacking,
  FundingRewardType,
} from "@/lib/admin/funding-promotions";

type PromoRow = {
  id: string;
  name: string;
  mode: "code" | "automatic";
  code: string | null;
  reward_type: FundingRewardType;
  reward_value: string;
  min_deposit_kobo: string;
  max_reward_kobo: string | null;
  total_limit: number | null;
  per_customer_limit: number;
  starts_at: Date | null;
  expires_at: Date | null;
  active: boolean;
};

const ZERO = BigInt(0);
const HUNDRED = BigInt(100);
const PERCENT_SCALE = BigInt(10_000);
const PERCENT_ROUNDING = BigInt(5_000);
const changed = (result: { rowCount: number | null }) => (result.rowCount ?? 0) > 0;
const COLUMNS = `id, name, mode, code, reward_type, reward_value, min_deposit_kobo,
  max_reward_kobo, total_limit, per_customer_limit, starts_at, expires_at, active`;

function toFundingPromo(row: PromoRow, used: string | number = 0): FundingPromotion {
  return {
    id: row.id,
    name: row.name,
    mode: row.mode,
    code: row.code,
    rewardType: row.reward_type,
    rewardValue: Number(row.reward_value),
    minDeposit: Number(BigInt(row.min_deposit_kobo)) / 100,
    maxReward: row.max_reward_kobo === null ? null : Number(BigInt(row.max_reward_kobo)) / 100,
    totalLimit: row.total_limit,
    perCustomerLimit: row.per_customer_limit,
    startsAt: row.starts_at?.toISOString() ?? null,
    expiresAt: row.expires_at?.toISOString() ?? null,
    active: row.active,
    used: Number(used),
  };
}

export async function listFundingPromotions(): Promise<FundingPromotion[]> {
  const { rows } = await getPool().query<PromoRow & { used: string }>(
    `select ${COLUMNS},
       ((select count(*) from funding_promo_redemptions r where r.promo_id = p.id) +
        (select count(*) from funding_promo_activations a
         where a.promo_id = p.id and p.active
           and (p.starts_at is null or p.starts_at <= now())
           and (p.expires_at is null or p.expires_at > now())))::text as used
     from funding_promotions p order by p.created_at desc`,
  );
  return rows.map((row) => toFundingPromo(row, row.used));
}

export async function getFundingPromotionSettings(): Promise<FundingPromotionSettings> {
  const { rows } = await getPool().query<{ stacking_mode: FundingPromoStacking }>(
    "select stacking_mode from funding_promo_settings where id = 'site'",
  );
  return { stackingMode: rows[0]?.stacking_mode ?? "exclusive" };
}

export async function saveFundingPromotionSettings(stackingMode: FundingPromoStacking): Promise<void> {
  await getPool().query(
    `insert into funding_promo_settings (id, stacking_mode)
     values ('site', $1)
     on conflict (id) do update set stacking_mode = excluded.stacking_mode, updated_at = now()`,
    [stackingMode],
  );
}

export async function saveFundingPromotion(id: string, input: FundingPromotionInput): Promise<boolean> {
  return changed(await getPool().query(
    `insert into funding_promotions
       (id, name, mode, code, reward_type, reward_value, min_deposit_kobo, max_reward_kobo,
        total_limit, per_customer_limit, starts_at, expires_at, active)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     on conflict (id) do update set
       name = excluded.name, mode = excluded.mode, code = excluded.code,
       reward_type = excluded.reward_type, reward_value = excluded.reward_value,
       min_deposit_kobo = excluded.min_deposit_kobo, max_reward_kobo = excluded.max_reward_kobo,
       total_limit = excluded.total_limit, per_customer_limit = excluded.per_customer_limit,
       starts_at = excluded.starts_at, expires_at = excluded.expires_at,
       active = excluded.active`,
    [
      id, input.name, input.mode, input.code, input.rewardType, input.rewardValue,
      Math.round(input.minDeposit * 100), input.maxReward === null ? null : Math.round(input.maxReward * 100),
      input.totalLimit, input.perCustomerLimit, input.startsAt, input.expiresAt, input.active,
    ],
  ));
}

export async function setFundingPromotionActive(id: string, active: boolean): Promise<boolean> {
  return changed(await getPool().query("update funding_promotions set active = $2 where id = $1", [id, active]));
}

export async function deleteFundingPromotion(id: string): Promise<boolean> {
  return changed(await getPool().query("delete from funding_promotions where id = $1", [id]));
}

export async function getCustomerFundingPromo(customerId: string): Promise<CustomerFundingPromo | null> {
  const { rows } = await getPool().query<{
    code: string;
    name: string;
    reward_type: FundingRewardType;
    reward_value: string;
    min_deposit_kobo: string;
  }>(
    `select p.code, p.name, p.reward_type, p.reward_value, p.min_deposit_kobo::text
     from funding_promo_activations a
     join funding_promotions p on p.id = a.promo_id
     where a.customer_id = $1 and p.active
       and (p.starts_at is null or p.starts_at <= now())
       and (p.expires_at is null or p.expires_at > now())`,
    [customerId],
  );
  const row = rows[0];
  return row ? {
    code: row.code,
    name: row.name,
    rewardType: row.reward_type,
    rewardValue: Number(row.reward_value),
    minDeposit: Number(BigInt(row.min_deposit_kobo)) / 100,
  } : null;
}

export type ActivateFundingPromoResult = "applied" | "already_applied" | "invalid" | "inactive" | "limit_reached";

export async function activateFundingPromo(customerId: string, code: string): Promise<ActivateFundingPromoResult> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("select id from customers where id = $1 for update", [customerId]);
    const { rows } = await client.query<PromoRow>(
      `select ${COLUMNS} from funding_promotions
       where upper(code) = $1 and mode = 'code' for update`,
      [code],
    );
    const promo = rows[0];
    if (!promo) {
      await client.query("rollback");
      return "invalid";
    }
    if (
      !promo.active ||
      (promo.starts_at && promo.starts_at.getTime() > Date.now()) ||
      (promo.expires_at && promo.expires_at.getTime() <= Date.now())
    ) {
      await client.query("rollback");
      return "inactive";
    }

    const current = await client.query<{ promo_id: string }>(
      "select promo_id from funding_promo_activations where customer_id = $1 for update",
      [customerId],
    );
    if (current.rows[0]?.promo_id === promo.id) {
      await client.query("commit");
      return "already_applied";
    }

    const usage = await client.query<{ total: string; mine: string }>(
      `select count(*)::text as total, count(*) filter (where customer_id = $2)::text as mine
       from (
         select promo_id, customer_id from funding_promo_redemptions
         union all
         select a.promo_id, a.customer_id
         from funding_promo_activations a
         join funding_promotions p on p.id = a.promo_id
         where p.active and (p.starts_at is null or p.starts_at <= now())
           and (p.expires_at is null or p.expires_at > now())
       ) uses where promo_id = $1`,
      [promo.id, customerId],
    );
    const total = Number(usage.rows[0]?.total ?? 0);
    const mine = Number(usage.rows[0]?.mine ?? 0);
    if ((promo.total_limit !== null && total >= promo.total_limit) || mine >= promo.per_customer_limit) {
      await client.query("rollback");
      return "limit_reached";
    }

    await client.query(
      `insert into funding_promo_activations (customer_id, promo_id)
       values ($1, $2)
       on conflict (customer_id) do update set promo_id = excluded.promo_id, activated_at = now()`,
      [customerId, promo.id],
    );
    await client.query("commit");
    return "applied";
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function clearCustomerFundingPromo(customerId: string): Promise<void> {
  await getPool().query("delete from funding_promo_activations where customer_id = $1", [customerId]);
}

function decimalHundredths(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Funding promotion reward value is invalid.");
  return BigInt(match[1]) * HUNDRED + BigInt((match[2] ?? "").padEnd(2, "0"));
}

function rewardAmount(promo: PromoRow, basisKobo: bigint): bigint {
  const value = decimalHundredths(promo.reward_value);
  let reward = promo.reward_type === "fixed"
    ? value
    : (basisKobo * value + PERCENT_ROUNDING) / PERCENT_SCALE;
  if (promo.max_reward_kobo !== null) {
    const cap = BigInt(promo.max_reward_kobo);
    if (reward > cap) reward = cap;
  }
  return reward;
}

export async function applyFundingPromotionRewards(
  client: PoolClient,
  customerId: string,
  paymentReference: string,
  netAmountKobo: bigint,
): Promise<bigint> {
  await client.query("select id from customers where id = $1 for update", [customerId]);
  const settingResult = await client.query<{ stacking_mode: FundingPromoStacking }>(
    "select stacking_mode from funding_promo_settings where id = 'site'",
  );
  const stackingMode = settingResult.rows[0]?.stacking_mode ?? "exclusive";
  const activationResult = await client.query<{ promo_id: string }>(
    "select promo_id from funding_promo_activations where customer_id = $1 for update",
    [customerId],
  );
  const codePromoId = activationResult.rows[0]?.promo_id ?? null;
  const candidateIds = await client.query<{ id: string }>(
    `select id from funding_promotions
     where (mode = 'automatic' and active and (starts_at is null or starts_at <= now())
            and (expires_at is null or expires_at > now()))
        or id = $1
     order by id`,
    [codePromoId],
  );
  const ids = candidateIds.rows.map((row) => row.id);
  if (ids.length === 0) return ZERO;

  const locked = await client.query<PromoRow>(
    `select ${COLUMNS} from funding_promotions where id = any($1::text[]) order by id for update`,
    [ids],
  );
  const now = Date.now();
  const candidates = locked.rows.filter((promo) =>
    promo.active &&
    (!promo.starts_at || promo.starts_at.getTime() <= now) &&
    (!promo.expires_at || promo.expires_at.getTime() > now),
  );
  const currentCode = candidates.find((promo) => promo.id === codePromoId && promo.mode === "code");
  const eligibleCodeByMinimum = currentCode && BigInt(currentCode.min_deposit_kobo) <= netAmountKobo;
  const automatic = candidates.filter((promo) =>
    promo.mode === "automatic" && BigInt(promo.min_deposit_kobo) <= netAmountKobo,
  );
  const counts = await client.query<{
    promo_id: string;
    total: string;
    mine: string;
  }>(
    `select promo_id, count(*)::text as total,
            count(*) filter (where customer_id = $2)::text as mine
     from (
       select promo_id, customer_id from funding_promo_redemptions
       union all
       select a.promo_id, a.customer_id
       from funding_promo_activations a
       join funding_promotions p on p.id = a.promo_id
       where p.active and (p.starts_at is null or p.starts_at <= now())
         and (p.expires_at is null or p.expires_at > now())
     ) uses
     where promo_id = any($1::text[])
     group by promo_id`,
    [ids, customerId],
  );
  const usageById = new Map(counts.rows.map((row) => [row.promo_id, { total: Number(row.total), mine: Number(row.mine) }]));
  const available = (promo: PromoRow, isActivatedCode: boolean) => {
    const usage = usageById.get(promo.id) ?? { total: 0, mine: 0 };
    const reservation = isActivatedCode ? 1 : 0;
    return (promo.total_limit === null || usage.total < promo.total_limit + reservation) &&
      usage.mine < promo.per_customer_limit + reservation;
  };
  const codeReward = eligibleCodeByMinimum && currentCode ? rewardAmount(currentCode, netAmountKobo) : ZERO;
  const eligibleCode = codeReward > ZERO && currentCode && available(currentCode, true) ? currentCode : null;
  const eligibleAutomatic = automatic
    .filter((promo) => available(promo, false))
    .map((promo) => ({ promo, reward: rewardAmount(promo, netAmountKobo) }))
    .filter(({ reward }) => reward > ZERO)
    .sort((a, b) => a.reward === b.reward ? a.promo.id.localeCompare(b.promo.id) : a.reward > b.reward ? -1 : 1);
  const selected = stackingMode === "stack"
    ? [
      ...(eligibleCode ? [{ promo: eligibleCode, reward: codeReward }] : []),
        ...eligibleAutomatic,
      ]
    : eligibleCode
      ? [{ promo: eligibleCode, reward: rewardAmount(eligibleCode, netAmountKobo) }]
      : eligibleAutomatic.slice(0, 1);
  const rewardedCode = selected.some(({ promo }) => promo.id === codePromoId);

  let totalReward = ZERO;
  for (const { promo, reward } of selected) {
    if (reward <= ZERO) continue;
    const redemption = await client.query(
      `insert into funding_promo_redemptions (payment_reference, promo_id, customer_id, basis_kobo, reward_kobo)
       values ($1, $2, $3, $4, $5)
       on conflict (payment_reference, promo_id) do nothing
       returning promo_id`,
      [paymentReference, promo.id, customerId, netAmountKobo.toString(), reward.toString()],
    );
    if (!changed(redemption)) continue;

    const ledgerReference = `funding-promo:${paymentReference}:${promo.id}`;
    const ledger = await client.query(
      `insert into vtu_wallet_ledger (reference, customer_id, direction, amount_kobo, source)
       values ($1, $2, 'credit', $3, 'funding_promo')
       on conflict (reference) do nothing
       returning reference`,
      [ledgerReference, customerId, reward.toString()],
    );
    if (!changed(ledger)) throw new Error("Funding promotion reward conflicts with an existing wallet entry.");

    const detail = `Funding bonus${promo.code ? ` · ${promo.code}` : ` · ${promo.name}`}`;
    const historyId = ledgerReference;
    await client.query(
      `insert into transactions (id, customer_id, service, title, detail, amount, direction, status)
       values ($1, $2, 'wallet', 'Funding bonus', $3, $4, 'credit', 'success')`,
      [historyId, customerId, detail, Number(reward) / 100],
    );
    totalReward += reward;
  }

  if (rewardedCode) {
    await client.query("delete from funding_promo_activations where customer_id = $1", [customerId]);
  } else if (codePromoId && !currentCode) {
    await client.query("delete from funding_promo_activations where customer_id = $1", [customerId]);
  }
  if (totalReward > ZERO) {
    await client.query(
      `update vtu_wallets set balance_kobo = balance_kobo + $2, updated_at = now()
       where customer_id = $1`,
      [customerId, totalReward.toString()],
    );
  }
  return totalReward;
}
