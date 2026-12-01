"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { SITE_CONTACT_LIMITS, type SiteContact } from "@/lib/admin/site-settings";
import { recordAudit } from "@/lib/db/audit";
import { saveSiteContact } from "@/lib/db/site-settings";

export type SiteSettingsResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): SiteSettingsResult => ({ ok: false, error });
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function saveSiteSettings(input: SiteContact): Promise<SiteSettingsResult> {
  const admin = await requirePermission("settings.manage");
  if (!input || typeof input !== "object") return fail("Check the contact details and try again.");

  const address = text(input.address);
  const email = text(input.email);
  const phone = text(input.phone);

  if (address.length > SITE_CONTACT_LIMITS.address) {
    return fail(`The address can be up to ${SITE_CONTACT_LIMITS.address} characters.`);
  }
  if (email.length > SITE_CONTACT_LIMITS.email) {
    return fail(`The email can be up to ${SITE_CONTACT_LIMITS.email} characters.`);
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail("Enter a valid email address.");
  }
  if (phone.length > SITE_CONTACT_LIMITS.phone) {
    return fail(`The phone number can be up to ${SITE_CONTACT_LIMITS.phone} characters.`);
  }

  try {
    await saveSiteContact({ address, email, phone });
    await recordAudit(admin, {
      action: "site_contact.save",
      summary: "Updated site contact information",
      meta: { addressConfigured: !!address, emailConfigured: !!email, phoneConfigured: !!phone },
    });
    revalidatePath("/");
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (error) {
    console.error("[site-settings] Could not save contact details", error);
    return fail("Something went wrong saving that. Try again.");
  }
}
