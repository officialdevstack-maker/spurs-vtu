import "server-only";
import { getPool } from "@/lib/db";

async function deleteCustomerData(client: Awaited<ReturnType<ReturnType<typeof getPool>["connect"]>>, customerIds: string[]) {
  if (customerIds.length === 0) return 0;
  const ids = [customerIds];

  await client.query("delete from funding_account_registry where customer_id = any($1::text[])", ids);
  await client.query("delete from paymentpoint_virtual_accounts where customer_id = any($1::text[])", ids);
  await client.query("delete from paymentpoint_funding_intents where customer_id = any($1::text[])", ids);
  await client.query("delete from paymentpoint_payments where customer_id = any($1::text[])", ids);
  await client.query("delete from flutterwave_virtual_accounts where customer_id = any($1::text[])", ids);
  await client.query("delete from flutterwave_funding_intents where customer_id = any($1::text[])", ids);
  await client.query("delete from flutterwave_payments where customer_id = any($1::text[])", ids);
  await client.query("delete from app_download_reward_claims where customer_id = any($1::text[])", ids);
  await client.query("delete from vtu_wallet_ledger where customer_id = any($1::text[])", ids);
  await client.query("delete from vtu_wallets where customer_id = any($1::text[])", ids);
  await client.query("delete from cashback_ledger where customer_id = any($1::text[])", ids);
  await client.query("delete from cashback_wallets where customer_id = any($1::text[])", ids);
  await client.query(
    `delete from vtu_api_rate_limits
     where key_id = any($1::text[])
        or key_id in (select id from vtu_api_keys where customer_id = any($1::text[]))`,
    ids,
  );
  await client.query("delete from staff_members where customer_id = any($1::text[])", ids);
  await client.query("delete from transactions where customer_id = any($1::text[])", ids);
  const result = await client.query("delete from customers where id = any($1::text[])", ids);
  return result.rowCount ?? 0;
}

export async function deleteVtuCustomerData(customerId: string): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const customer = await client.query(
      "select id from customers where id = $1 for update",
      [customerId],
    );
    if ((customer.rowCount ?? 0) === 0) {
      await client.query("commit");
      return false;
    }

    await deleteCustomerData(client, [customerId]);
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function pruneInactiveVtuCustomers(cutoff: Date, limit: number): Promise<number> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const candidates = await client.query<{ id: string }>(
      `select c.id
       from customers c
       where c.last_seen_at < $1
         and not exists (select 1 from staff_members s where s.customer_id = c.id)
         and not exists (
           select 1 from vtu_wallets w where w.customer_id = c.id and w.balance_kobo > 0
         )
         and not exists (
           select 1 from cashback_wallets w where w.customer_id = c.id and w.balance_kobo > 0
         )
         and not exists (
           select 1 from transactions t
           where t.customer_id = c.id
             and (t.status = 'pending' or exists (
               select 1 from reconciliation_items r
               where r.transaction_id = t.id and r.status = 'open'
             ))
         )
         and not exists (
           select 1 from flutterwave_virtual_accounts a
           where a.customer_id = c.id and a.status = 'active'
         )
         and not exists (
           select 1 from paymentpoint_virtual_accounts a
           where a.customer_id = c.id and a.status = 'active'
         )
         and not exists (
           select 1 from flutterwave_funding_intents i
           where i.customer_id = c.id and i.status in ('creating', 'pending')
         )
         and not exists (
           select 1 from paymentpoint_funding_intents i
           where i.customer_id = c.id and i.status in ('creating', 'pending')
         )
       order by c.last_seen_at, c.id
       limit $2
       for update of c skip locked`,
      [cutoff, limit],
    );
    if (candidates.rows.length === 0) {
      await client.query("commit");
      return 0;
    }

    const deleted = await deleteCustomerData(client, candidates.rows.map((row) => row.id));
    await client.query("commit");
    return deleted;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
