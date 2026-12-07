import "server-only";
import { getPool } from "@/lib/db";

export async function registerAppInstallation(input: {
  installationIdHash: string;
  customerId: string;
  appVersion: string;
  osVersion: string;
}): Promise<void> {
  await getPool().query(
    `insert into app_installations
      (installation_id_hash, customer_id, app_version, os_version)
     values ($1, $2, $3, $4)
     on conflict (installation_id_hash, customer_id) do update
       set app_version = excluded.app_version,
           os_version = excluded.os_version,
           last_seen_at = now()`,
    [input.installationIdHash, input.customerId, input.appVersion, input.osVersion],
  );
}

export async function isRegisteredAppInstallation(
  installationIdHash: string,
  customerId: string,
): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `update app_installations
        set last_seen_at = now()
      where installation_id_hash = $1 and customer_id = $2`,
    [installationIdHash, customerId],
  );
  return (rowCount ?? 0) > 0;
}
