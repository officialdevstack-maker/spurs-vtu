import type { Metadata } from "next";
import { connection } from "next/server";
import { SmsSettingsManager } from "@/components/admin/sms/settings-manager";
import { getAdminAccess, requirePermission } from "@/lib/admin/auth";
import { getSmsSettings } from "@/lib/db/sms";

export const metadata: Metadata = { title: "Bulk SMS | Spur VTU" };

export default async function SmsAdminPage() {
  await connection();
  await requirePermission("products.view");
  const [{ permissions }, settings] = await Promise.all([getAdminAccess(), getSmsSettings()]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Bulk SMS</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Set pricing and availability. Configure the provider endpoint under Admin → Gateways → Providers.
        </p>
      </header>

      <section className="max-w-3xl rounded-2xl border border-gray-200 p-5 dark:border-white/10">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">Provider endpoint setup</h2>
        <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
          The database migration adds Bulk SMS to the existing Bilalsadasub provider. Enable the provider and its SMS endpoint, then save the endpoint API key with the “Token ” prefix. Other Bilalsadasub services keep their existing login authentication.
        </p>
        <dl className="mt-3 space-y-2 text-sm">
          <div><dt className="inline font-semibold">Service: </dt><dd className="inline">Bulk SMS</dd></div>
          <div><dt className="inline font-semibold">Method and path: </dt><dd className="inline">POST /api/bulksms</dd></div>
          <div>
            <dt className="inline font-semibold">Body template: </dt>
            <dd className="inline break-all font-mono text-xs">
              {"{\"sender\":{sender},\"number\":{number},\"message\":{message},\"request-id\":{reference}}"}
            </dd>
          </div>
          <div><dt className="inline font-semibold">Response status path: </dt><dd className="inline">status</dd></div>
        </dl>
        <p className="mt-3 text-xs text-gray-600 dark:text-[#9FB3B7]">
          Store the provider key as an API key in the Authorization header with the value prefix “Token ”.
          Confirm the provider&apos;s recipient limit and request-id deduplication behavior before relying on retries.
          The platform sender ID must be approved by your provider.
        </p>
        <p className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
          Configure the SMS provider credentials in Admin → Gateways → Providers. The platform sender ID is managed below.
        </p>
      </section>

      <SmsSettingsManager settings={settings} canManage={permissions.has("products.manage")} />
    </div>
  );
}
