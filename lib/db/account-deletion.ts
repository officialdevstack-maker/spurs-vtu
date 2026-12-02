import "server-only";
import { getPool } from "@/lib/db";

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

    await client.query("delete from funding_account_registry where customer_id = $1", [customerId]);
    await client.query("delete from paymentpoint_virtual_accounts where customer_id = $1", [customerId]);
    await client.query("delete from paymentpoint_funding_intents where customer_id = $1", [customerId]);
    await client.query("delete from paymentpoint_payments where customer_id = $1", [customerId]);
    await client.query("delete from flutterwave_virtual_accounts where customer_id = $1", [customerId]);
    await client.query("delete from flutterwave_funding_intents where customer_id = $1", [customerId]);
    await client.query("delete from flutterwave_payments where customer_id = $1", [customerId]);
    await client.query("delete from vtu_wallet_ledger where customer_id = $1", [customerId]);
    await client.query("delete from vtu_wallets where customer_id = $1", [customerId]);
    await client.query("delete from cashback_ledger where customer_id = $1", [customerId]);
    await client.query("delete from cashback_wallets where customer_id = $1", [customerId]);
    await client.query(
      `delete from vtu_api_rate_limits
       where key_id = $1
          or key_id in (select id from vtu_api_keys where customer_id = $2)`,
      [`user:${customerId}`, customerId],
    );
    await client.query("delete from transactions where customer_id = $1", [customerId]);
    await client.query("delete from customers where id = $1", [customerId]);
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
