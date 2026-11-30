import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";

export type ReconKind = "late_success" | "stuck_pending" | "wallet_funding";
export type ReconResolution =
  | "recharged"
  | "written_off"
  | "confirmed_success"
  | "failed_refunded"
  | "wallet_credited"
  | "wallet_not_received";
export type FundingProvider = "flutterwave" | "paymentpoint";

export type ReconItem = {
  id: string;
  transactionId: string;
  kind: ReconKind;
  title: string;
  amount: number;
  customer: string;
  providerName: string | null;
  txStatus: string;
  at: string;
  fundingProvider: FundingProvider | null;
  paymentTransactionId: string | null;
  receivedAmount: number | null;
  accountNumber: string | null;
  hasPaymentRecord: boolean;
};

export async function openReconciliation(transactionId: string, kind: ReconKind, providerId: string | null) {
  await getPool().query(
    `insert into reconciliation_items (id, transaction_id, kind, provider_id)
     select $1, $2, $3, $4
     where not exists (
       select 1 from reconciliation_items
       where transaction_id = $2 and status = 'open'
     )`,
    [randomUUID(), transactionId, kind, providerId],
  );
}

export async function listOpenReconciliation(limit = 100): Promise<ReconItem[]> {
  const { rows } = await getPool().query<{
    id: string; transaction_id: string; kind: ReconKind; title: string; amount: string;
    username: string | null; name: string | null; provider_name: string | null;
    tx_status: string; created_at: Date; funding_provider: FundingProvider | null;
    payment_transaction_id: string | null; received_amount_kobo: string | null;
    account_number: string | null; has_payment_record: boolean;
  }>(
    `select r.id, r.transaction_id, r.kind, t.title, t.amount, c.username, c.name,
            p.name as provider_name, t.status as tx_status, t.created_at,
            case
              when ppi.reference is not null or pp.transaction_id is not null then 'paymentpoint'
              when ffi.reference is not null or fw.transaction_id is not null then 'flutterwave'
            end as funding_provider,
            coalesce(pp.transaction_id, fw.transaction_id) as payment_transaction_id,
            coalesce(pp.amount_kobo::text, fw.amount_kobo::text) as received_amount_kobo,
            coalesce(pp.account_number, ppi.account_number) as account_number,
            (pp.transaction_id is not null or fw.transaction_id is not null) as has_payment_record
     from reconciliation_items r
     join transactions t on t.id = r.transaction_id
     join customers c on c.id = t.customer_id
     left join providers p on p.id = r.provider_id
     left join flutterwave_funding_intents ffi on ffi.reference = t.id
     left join paymentpoint_funding_intents ppi on ppi.reference = t.id
     left join lateral (
       select fp.transaction_id, fp.amount_kobo, fp.created_at
       from flutterwave_payments fp
       where fp.transaction_id = case when t.id like 'flw-%' then substring(t.id from 5) end
          or (ffi.reference is not null and fp.reference = ffi.reference)
       order by fp.created_at desc
       limit 1
     ) fw on true
     left join lateral (
       select pp.transaction_id, pp.amount_kobo, pp.account_number, pp.created_at
       from paymentpoint_payments pp
       where pp.transaction_id = case when t.id like 'pp-%' then substring(t.id from 4) end
          or (ppi.reference is not null and pp.account_number = ppi.account_number)
       order by pp.created_at desc
       limit 1
     ) pp on true
     where r.status = 'open'
     order by r.created_at
     limit $1`,
    [limit],
  );
  return rows.map((r) => ({
    id: r.id,
    transactionId: r.transaction_id,
    kind: r.kind,
    title: r.title,
    amount: Number(r.amount),
    customer: r.username ? `@${r.username}` : (r.name ?? "unknown"),
    providerName: r.provider_name,
    txStatus: r.tx_status,
    at: r.created_at.toISOString(),
    fundingProvider: r.funding_provider,
    paymentTransactionId: r.payment_transaction_id,
    receivedAmount: r.received_amount_kobo === null ? null : Number(r.received_amount_kobo) / 100,
    accountNumber: r.account_number,
    hasPaymentRecord: r.has_payment_record,
  }));
}

export async function queueManualReconciliation(olderThanMinutes = 60) {
  const { rows } = await getPool().query<{ kind: ReconKind }>(
    `with candidates as (
       select t.id as transaction_id, 'stuck_pending'::text as kind, t.provider_id
       from transactions t
       where t.status = 'pending'
         and t.direction = 'debit'
         and t.provider_id is not null
         and t.created_at <= now() - make_interval(mins => $1::int)
       union all
       select t.id, 'wallet_funding'::text, null::text
       from transactions t
       where t.status = 'pending'
         and t.service = 'wallet'
         and t.direction = 'credit'
         and t.created_at <= now() - make_interval(mins => $1::int)
         and (
           exists (
             select 1 from flutterwave_funding_intents f
             where f.reference = t.id and f.status in ('pending', 'review')
           )
           or exists (
             select 1 from paymentpoint_funding_intents p
             where p.reference = t.id and p.status in ('pending', 'review')
           )
           or exists (
             select 1 from flutterwave_payments f
             where f.review_required and (
               f.transaction_id = case when t.id like 'flw-%' then substring(t.id from 5) end
               or f.reference = t.id
             )
           )
           or exists (
             select 1 from paymentpoint_payments p
             where p.review_required and (
               p.transaction_id = case when t.id like 'pp-%' then substring(t.id from 4) end
               or exists (
                 select 1 from paymentpoint_funding_intents i
                 where i.reference = t.id and i.account_number = p.account_number
               )
             )
           )
         )
     )
     insert into reconciliation_items (id, transaction_id, kind, provider_id)
     select gen_random_uuid()::text, transaction_id, kind, provider_id
     from candidates
     on conflict (transaction_id) where status = 'open' do nothing
     returning kind`,
    [olderThanMinutes],
  );
  return {
    purchases: rows.filter((row) => row.kind === "stuck_pending").length,
    walletFunding: rows.filter((row) => row.kind === "wallet_funding").length,
  };
}

export async function getOpenItem(id: string) {
  const { rows } = await getPool().query<{
    id: string; transaction_id: string; kind: ReconKind; provider_id: string | null;
    customer_id: string; amount: string; funding_provider: FundingProvider | null;
  }>(
    `select r.id, r.transaction_id, r.kind, r.provider_id, t.customer_id, t.amount,
            case
              when exists (select 1 from paymentpoint_funding_intents p where p.reference = t.id)
                or exists (
                  select 1 from paymentpoint_payments p
                  where p.transaction_id = case when t.id like 'pp-%' then substring(t.id from 4) end
                )
                then 'paymentpoint'
              when exists (select 1 from flutterwave_funding_intents f where f.reference = t.id)
                or exists (
                  select 1 from flutterwave_payments f
                  where f.transaction_id = case when t.id like 'flw-%' then substring(t.id from 5) end
                )
                then 'flutterwave'
            end as funding_provider
     from reconciliation_items r join transactions t on t.id = r.transaction_id
     where r.id = $1 and r.status = 'open'`,
    [id],
  );
  const r = rows[0];
  return r
    ? { id: r.id, transactionId: r.transaction_id, kind: r.kind, providerId: r.provider_id,
        customerId: r.customer_id, amount: Number(r.amount), fundingProvider: r.funding_provider }
    : null;
}

export async function resolveItem(id: string, resolution: ReconResolution, note: string, adminId: string) {
  const { rowCount } = await getPool().query(
    `update reconciliation_items
     set status = 'resolved', resolution = $2, note = $3, resolved_by = $4, resolved_at = now()
     where id = $1 and status = 'open'`,
    [id, resolution, note, adminId],
  );
  return (rowCount ?? 0) > 0;
}

export async function markRecharged(transactionId: string): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `update transactions set status = 'success', failure_reason = null, updated_at = now()
     where id = $1 and status = 'failed'`,
    [transactionId],
  );
  return (rowCount ?? 0) > 0;
}

export async function getTransactionProviderId(id: string): Promise<string | null> {
  const { rows } = await getPool().query<{ provider_id: string | null }>(
    "select provider_id from transactions where id = $1 and status = 'pending'",
    [id],
  );
  return rows[0]?.provider_id ?? null;
}
