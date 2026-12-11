import "server-only";
import { getPool } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export type SmsSettings = {
  enabled: boolean;
  unitCost: number;
  unitPrice: number;
  maxRecipients: number;
  senderId: string;
  hasTermiiApiKey: boolean;
};
export type SmsSettingsInput = Omit<SmsSettings, "hasTermiiApiKey">;

type SmsSettingsRow = {
  enabled: boolean;
  unit_cost: string;
  unit_price: string;
  max_recipients: number;
  sender_id: string;
  has_termii_api_key: boolean;
};

const DEFAULT_SETTINGS: SmsSettings = {
  enabled: false,
  unitCost: 0,
  unitPrice: 0,
  maxRecipients: 100,
  senderId: "SpurVTU",
  hasTermiiApiKey: false,
};

export async function getSmsSettings(): Promise<SmsSettings> {
  const { rows } = await getPool().query<SmsSettingsRow>(
    `select enabled, unit_cost::text, unit_price::text, max_recipients, sender_id,
            termii_api_key_enc is not null as has_termii_api_key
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
        hasTermiiApiKey: row.has_termii_api_key,
      }
    : DEFAULT_SETTINGS;
}

export async function getTermiiCredentials(): Promise<{ apiKey: string | null; senderId: string }> {
  const { rows } = await getPool().query<{ termii_api_key_enc: string | null; sender_id: string }>(
    "select termii_api_key_enc, sender_id from sms_settings where id = true",
  );
  const row = rows[0];
  return {
    apiKey: row?.termii_api_key_enc ? decryptSecret(row.termii_api_key_enc) : null,
    senderId: row?.sender_id ?? DEFAULT_SETTINGS.senderId,
  };
}

export async function saveSmsSettings(
  settings: SmsSettingsInput,
  credentials: { termiiApiKey?: string; clearTermiiApiKey?: boolean } = {},
): Promise<void> {
  const encryptedApiKey = credentials.termiiApiKey ? encryptSecret(credentials.termiiApiKey) : null;
  await getPool().query(
    `insert into sms_settings
       (id, enabled, unit_cost, unit_price, max_recipients, sender_id, termii_api_key_enc)
     values (true, $1, $2, $3, $4, $5, $6)
     on conflict (id) do update
       set enabled = excluded.enabled, unit_cost = excluded.unit_cost,
           unit_price = excluded.unit_price, max_recipients = excluded.max_recipients,
           sender_id = excluded.sender_id,
           termii_api_key_enc = case
             when $8 then null
             when $7::text is not null then $7
             else sms_settings.termii_api_key_enc
           end,
           updated_at = now()`,
    [
      settings.enabled,
      settings.unitCost,
      settings.unitPrice,
      settings.maxRecipients,
      settings.senderId,
      encryptedApiKey,
      encryptedApiKey,
      credentials.clearTermiiApiKey === true,
    ],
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
