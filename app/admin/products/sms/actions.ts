"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { recordAudit } from "@/lib/db/audit";
import { saveSmsSettings, type SmsSettings } from "@/lib/db/sms";
import { SMS_ADMIN_PATH, SMS_PATH } from "@/lib/sms-purchase";

export type SmsSettingsActionResult = { ok: true } | { ok: false; error: string };

export async function updateSmsSettings(input: unknown): Promise<SmsSettingsActionResult> {
  const admin = await requirePermission("products.manage");
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Check the SMS settings and try again." };
  }
  const raw = input as Partial<SmsSettings>;
  if (
    typeof raw.enabled !== "boolean" ||
    typeof raw.unitCost !== "number" || !Number.isFinite(raw.unitCost) || raw.unitCost < 0 || raw.unitCost > 1_000_000 ||
    typeof raw.unitPrice !== "number" || !Number.isFinite(raw.unitPrice) || raw.unitPrice < 0 || raw.unitPrice > 1_000_000 ||
    !Number.isInteger(raw.maxRecipients) || (raw.maxRecipients ?? 0) < 1 || (raw.maxRecipients ?? 0) > 1000
  ) {
    return { ok: false, error: "Enter valid SMS prices and a recipient limit from 1 to 1,000." };
  }
  if (raw.enabled && raw.unitPrice <= 0) {
    return { ok: false, error: "Set a customer price above zero before enabling Bulk SMS." };
  }
  if (raw.unitPrice < raw.unitCost) {
    return { ok: false, error: "The customer price can't be lower than the provider cost." };
  }

  const maxRecipients = Number(raw.maxRecipients);
  const settings: SmsSettings = {
    enabled: raw.enabled,
    unitCost: Math.round(raw.unitCost * 100) / 100,
    unitPrice: Math.round(raw.unitPrice * 100) / 100,
    maxRecipients,
  };
  try {
    await saveSmsSettings(settings);
    await recordAudit(admin, {
      action: "sms.settings.update",
      target: "sms",
      summary: `${settings.enabled ? "Enabled" : "Updated"} Bulk SMS settings`,
      meta: {
        enabled: settings.enabled,
        unitCost: settings.unitCost,
        unitPrice: settings.unitPrice,
        maxRecipients: settings.maxRecipients,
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
