import "server-only";
import { getPool } from "@/lib/db";
import { MAX_MESSAGE, SENDER_PATTERN } from "@/lib/sms-purchase";

export type SmsSettings = {
  enabled: boolean;
  unitCost: number;
  unitPrice: number;
  maxRecipients: number;
  senderId: string;
};
export type SmsSettingsInput = SmsSettings;

type SmsSettingsRow = {
  enabled: boolean;
  unit_cost: string;
  unit_price: string;
  max_recipients: number;
  sender_id: string;
};

const DEFAULT_SETTINGS: SmsSettings = {
  enabled: false,
  unitCost: 0,
  unitPrice: 0,
  maxRecipients: 100,
  senderId: "SpurVTU",
};

export async function getSmsSettings(): Promise<SmsSettings> {
  const { rows } = await getPool().query<SmsSettingsRow>(
    `select enabled, unit_cost::text, unit_price::text, max_recipients, sender_id
     from sms_settings where id = true`,
  );
  const row = rows[0];
  return row
    ? {
        enabled: row.enabled,
        unitCost: Number(row.unit_cost),
        unitPrice: Number(row.unit_price),
        maxRecipients: row.max_recipients,
        senderId: row.sender_id,
      }
    : DEFAULT_SETTINGS;
}

export async function saveSmsSettings(settings: SmsSettingsInput): Promise<void> {
  await getPool().query(
    `insert into sms_settings
       (id, enabled, unit_cost, unit_price, max_recipients, sender_id)
     values (true, $1, $2, $3, $4, $5)
     on conflict (id) do update
       set enabled = excluded.enabled, unit_cost = excluded.unit_cost,
           unit_price = excluded.unit_price, max_recipients = excluded.max_recipients,
           sender_id = excluded.sender_id,
           updated_at = now()`,
    [
      settings.enabled,
      settings.unitCost,
      settings.unitPrice,
      settings.maxRecipients,
      settings.senderId,
    ],
  );
}

export async function pickSmsProvider(preferredId: string | null = null): Promise<string | null> {
  const { rows } = await getPool().query<{ id: string }>(
    `select p.id from providers p
     join provider_endpoints e on e.provider_id = p.id and e.service = 'sms' and e.active
     where p.enabled and (e.auth_type_override is null or e.auth_secret_override_enc is not null)
       and ($1::text is null or p.id = $1)
     order by p.priority, p.name limit 1`,
    [preferredId],
  );
  return rows[0]?.id ?? null;
}

export async function getSmsCatalog() {
  const [settings, providerId] = await Promise.all([getSmsSettings(), pickSmsProvider(null)]);
  if (
    !settings.enabled ||
    settings.unitPrice <= 0 ||
    !providerId ||
    !SENDER_PATTERN.test(settings.senderId)
  ) return null;

  return {
    sender: settings.senderId,
    unitPrice: settings.unitPrice,
    maxRecipients: settings.maxRecipients,
    maxMessageLength: MAX_MESSAGE,
  };
}
