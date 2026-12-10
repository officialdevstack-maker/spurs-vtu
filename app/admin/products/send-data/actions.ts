"use server";

import { requirePermission } from "@/lib/admin/auth";
import { findCustomerByIdentifier } from "@/lib/db/customers";
import { recordAudit } from "@/lib/db/audit";
import { normalizePhone } from "@/lib/phone";
import { sendDataGift, type GiftResult } from "@/lib/admin-gift";

export async function sendGift(input: unknown): Promise<GiftResult> {
  const admin = await requirePermission("settings.manage");
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Check the details and try again." };
  }
  const raw = input as Record<string, unknown>;
  const who = typeof raw.customer === "string" ? raw.customer.trim() : "";
  const note = typeof raw.note === "string" ? raw.note.trim() : "";
  if (who.length < 2 || who.length > 100) {
    return { ok: false, error: "Enter a username, email, phone number or Spurs ID." };
  }
  if (note.length < 3 || note.length > 200) {
    return { ok: false, error: "Add a reason of 3 to 200 characters." };
  }
  if (typeof raw.planId !== "string" || typeof raw.phone !== "string" || typeof raw.reference !== "string") {
    return { ok: false, error: "Check the details and try again." };
  }

  const customer = await findCustomerByIdentifier(who);
  if (!customer) {
    return { ok: false, error: "No customer found. They need to log in to Spur VTU once first." };
  }

  const phone = normalizePhone(raw.phone);
  const result = await sendDataGift({
    customerId: customer.id,
    planId: raw.planId,
    phone,
    reference: raw.reference,
    skipNetworkCheck: raw.skipNetworkCheck === true,
  });
  await recordAudit(admin, {
    action: result.ok ? "data.gift" : "data.gift.failed",
    target: customer.id,
    summary: result.ok
      ? `Sent data gift to ${phone}: ${note}`
      : `Data gift to ${phone} did not go through: ${note}`,
    meta: {
      planId: raw.planId,
      phone,
      reference: raw.reference,
      note,
      ...(!result.ok ? { error: result.error } : {}),
    },
  });
  return result;
}
