import "server-only";
import { getPool } from "@/lib/db";

export type SmsSettings = {
  enabled: boolean;
  unitCost: number;
  unitPrice: number;
  maxRecipients: number;
};

type SmsSettingsRow = {
  enabled: boolean;
  unit_cost: string;
  unit_price: string;
  max_recipients: number;
};

const DEFAULT_SETTINGS: SmsSettings = {
  enabled: false,
  unitCost: 0,
  unitPrice: 0,
  maxRecipients: 100,
};

export async function getSmsSettings(): Promise<SmsSettings> {
  const { rows } = await getPool().query<SmsSettingsRow>(
    "select enabled, unit_cost::text, unit_price::text, max_recipients from sms_settings where id = true",
  );
  const row = rows[0];
  return row
    ? {
        enabled: row.enabled,
        unitCost: Number(row.unit_cost),
        unitPrice: Number(row.unit_price),
        maxRecipients: row.max_recipients,
      }
    : DEFAULT_SETTINGS;
}

export async function saveSmsSettings(settings: SmsSettings): Promise<void> {
  await getPool().query(
    `insert into sms_settings (id, enabled, unit_cost, unit_price, max_recipients)
     values (true, $1, $2, $3, $4)
     on conflict (id) do update
       set enabled = excluded.enabled, unit_cost = excluded.unit_cost,
           unit_price = excluded.unit_price, max_recipients = excluded.max_recipients,
           updated_at = now()`,
    [settings.enabled, settings.unitCost, settings.unitPrice, settings.maxRecipients],
  );
}

export async function pickSmsProvider(preferredId: string | null = null): Promise<string | null> {
  const { rows } = await getPool().query<{ id: string }>(
    `select p.id from providers p
     join provider_endpoints e on e.provider_id = p.id and e.service = 'sms' and e.active
     where p.enabled and ($1::text is null or p.id = $1)
     order by p.priority, p.name limit 1`,
    [preferredId],
  );
  return rows[0]?.id ?? null;
}
