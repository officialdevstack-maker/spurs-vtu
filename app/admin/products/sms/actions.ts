"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { recordAudit } from "@/lib/db/audit";
import { saveSmsSettings, type SmsSettings, type SmsSettingsInput } from "@/lib/db/sms";
import { SMS_ADMIN_PATH, SMS_PATH, SENDER_PATTERN } from "@/lib/sms-purchase";

export type SmsSettingsActionResult = { ok: true } | { ok: false; error: string };

export async function updateSmsSettings(input: unknown): Promise<SmsSettingsActionResult> {
  const admin = await requirePermission("products.manage");
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Check the SMS settings and try again." };
  }
  const raw = input as Partial<SmsSettings> & { termiiApiKey?: unknown; clearTermiiApiKey?: unknown };
  if (
    typeof raw.enabled !== "boolean" ||
    typeof raw.unitCost !== "number" || !Number.isFinite(raw.unitCost) || raw.unitCost < 0 || raw.unitCost > 1_000_000 ||
    typeof raw.unitPrice !== "number" || !Number.isFinite(raw.unitPrice) || raw.unitPrice < 0 || raw.unitPrice > 1_000_000 ||
    !Number.isInteger(raw.maxRecipients) || (raw.maxRecipients ?? 0) < 1 || (raw.maxRecipients ?? 0) > 1000 ||
    typeof raw.senderId !== "string" || !SENDER_PATTERN.test(raw.senderId.trim()) ||
    (raw.termiiApiKey !== undefined && typeof raw.termiiApiKey !== "string") ||
    (raw.clearTermiiApiKey !== undefined && typeof raw.clearTermiiApiKey !== "boolean")
  ) {
    return { ok: false, error: "Enter valid SMS prices, sender ID, and a recipient limit from 1 to 1,000." };
  }
  const termiiApiKey = typeof raw.termiiApiKey === "string" ? raw.termiiApiKey.trim() : "";
  const clearTermiiApiKey = raw.clearTermiiApiKey === true;
  if (termiiApiKey.length > 500 || /[\r\n]/.test(termiiApiKey) || (termiiApiKey && clearTermiiApiKey)) {
    return { ok: false, error: "Check the Termii API key and try again." };
  }
  if (raw.enabled && raw.unitPrice <= 0) {
    return { ok: false, error: "Set a customer price above zero before enabling Bulk SMS." };
  }
  if (raw.unitPrice < raw.unitCost) {
    return { ok: false, error: "The customer price can't be lower than the provider cost." };
  }

  const maxRecipients = Number(raw.maxRecipients);
  const settings: SmsSettingsInput = {
    enabled: raw.enabled,
    unitCost: Math.round(raw.unitCost * 100) / 100,
    unitPrice: Math.round(raw.unitPrice * 100) / 100,
    maxRecipients,
    senderId: raw.senderId.trim(),
  };
  try {
    await saveSmsSettings(settings, {
      termiiApiKey: termiiApiKey || undefined,
      clearTermiiApiKey,
    });
    await recordAudit(admin, {
      action: "sms.settings.update",
      target: "sms",
      summary: `${settings.enabled ? "Enabled" : "Updated"} Bulk SMS settings`,
      meta: {
        enabled: settings.enabled,
        unitCost: settings.unitCost,
        unitPrice: settings.unitPrice,
        maxRecipients: settings.maxRecipients,
        senderId: settings.senderId,
        termiiApiKeyUpdated: !!termiiApiKey,
        termiiApiKeyCleared: clearTermiiApiKey,
      },
    });
    revalidatePath(SMS_ADMIN_PATH);
    revalidatePath(SMS_PATH);
    return { ok: true };
  } catch (error) {
    console.error("[sms-settings] Could not update Bulk SMS settings", error);
    return { ok: false, error: "Something went wrong saving the SMS settings. Try again." };
  }
}
