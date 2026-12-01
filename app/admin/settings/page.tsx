import type { Metadata } from "next";
import { connection } from "next/server";
import { SiteSettingsManager } from "@/components/admin/site-settings-manager";
import { requirePermission } from "@/lib/admin/auth";
import { getSiteContact } from "@/lib/db/site-settings";

export const metadata: Metadata = { title: "Site settings | Spur VTU" };

export default async function SiteSettingsPage() {
  await connection();
  await requirePermission("settings.manage");
  const contact = await getSiteContact();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Site settings</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Manage the address and contact information displayed on the home page.
        </p>
      </header>
      <SiteSettingsManager contact={contact} />
    </div>
  );
}
