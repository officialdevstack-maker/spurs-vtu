"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { parseDataPruningSettings, type DataPruningSettings } from "@/lib/admin/data-pruning";
import { SITE_CONTACT_LIMITS, type SiteSettingsInput } from "@/lib/admin/site-settings";
import { recordAudit } from "@/lib/db/audit";
import { saveDataPruningSettings as persistDataPruningSettings } from "@/lib/db/data-pruning";
import { saveSiteSettings as persistSiteSettings } from "@/lib/db/site-settings";

export type SiteSettingsResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): SiteSettingsResult => ({ ok: false, error });
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function saveSiteSettings(input: SiteSettingsInput): Promise<SiteSettingsResult> {
  const admin = await requirePermission("settings.manage");
  if (!input || typeof input !== "object") return fail("Check the contact details and try again.");

  const address = text(input.address);
  const email = text(input.email);
  const phone = text(input.phone);
  const fundingBvn = text(input.fundingBvn);
  const clearFundingBvn = input.clearFundingBvn === true;
  const minimumAppVersion = text(input.minimumAppVersion);
  const maintenanceEnabled = input.maintenanceEnabled === true;
  const maintenanceMessage = text(input.maintenanceMessage);
  const appDownloadUrl = text(input.appDownloadUrl);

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
  if (minimumAppVersion && !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(minimumAppVersion)) {
    return fail("Enter a valid app version such as 1.2.0.");
  }
  if (maintenanceMessage.length > 500) {
    return fail("The maintenance message can be up to 500 characters.");
  }
  if (appDownloadUrl && !/^https?:\/\/\S+$/.test(appDownloadUrl)) {
    return fail("Enter a valid HTTP or HTTPS app download URL.");
  }
  if (fundingBvn && !clearFundingBvn && !/^\d{11}$/.test(fundingBvn)) {
    return fail("Enter a valid 11-digit funding BVN.");
  }

  try {
    await persistSiteSettings(
      { address, email, phone },
      fundingBvn,
      clearFundingBvn,
      { minimumAppVersion, maintenanceEnabled, maintenanceMessage, appDownloadUrl },
    );
    await recordAudit(admin, {
      action: "site_contact.save",
      summary: "Updated site contact and funding settings",
      meta: {
        addressConfigured: !!address,
        emailConfigured: !!email,
        phoneConfigured: !!phone,
        fundingBvnUpdated: !!fundingBvn || clearFundingBvn,
        minimumAppVersionConfigured: !!minimumAppVersion,
        maintenanceEnabled,
        appDownloadUrlConfigured: !!appDownloadUrl,
      },
    });
    revalidatePath("/");
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (error) {
    console.error(
      "[site-settings] Could not save settings",
      error instanceof Error ? error.name : "Unknown error",
    );
    return fail("Something went wrong saving that. Try again.");
  }
}

export async function saveDataPruningSettings(input: DataPruningSettings): Promise<SiteSettingsResult> {
  const admin = await requirePermission("settings.manage");
  const settings = parseDataPruningSettings(input);
  if (!settings) return fail("Use a whole-number retention period from 7 to 3,650 days for each category.");

  try {
    await persistDataPruningSettings(settings);
    await recordAudit(admin, {
      action: "data_pruning.settings",
      summary: "Updated scheduled data-pruning settings",
      meta: {
        enabledCategories: Object.entries(settings).filter(([, rule]) => rule.enabled).map(([category]) => category),
      },
    });
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (error) {
    console.error(
      "[data-pruning] Could not save settings",
      error instanceof Error ? error.name : "Unknown error",
    );
    return fail("Something went wrong saving the pruning settings. Try again.");
  }
}
