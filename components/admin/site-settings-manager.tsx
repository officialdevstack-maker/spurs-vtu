"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSiteSettings } from "@/app/admin/settings/actions";
import { Tabs, type TabItem } from "@/components/admin/tabs";
import { DataPruningSettingsPanel } from "@/components/admin/data-pruning-settings";
import { FundingPromoStackingSettings } from "@/components/admin/funding-promo-stacking-settings";
import type { DataPruningSettings } from "@/lib/admin/data-pruning";
import type { FundingPromotionSettings } from "@/lib/admin/funding-promotions";
import { SITE_CONTACT_LIMITS, type SiteSettings } from "@/lib/admin/site-settings";

const field =
  "w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";

export function SiteSettingsManager({
  settings,
  promotionSettings,
  dataPruningSettings,
}: {
  settings: SiteSettings;
  promotionSettings: FundingPromotionSettings;
  dataPruningSettings: DataPruningSettings;
}) {
  const [address, setAddress] = useState(settings.address);
  const [email, setEmail] = useState(settings.email);
  const [phone, setPhone] = useState(settings.phone);
  const [fundingBvnConfigured, setFundingBvnConfigured] = useState(settings.fundingBvnConfigured);
  const [fundingBvn, setFundingBvn] = useState("");
  const [clearFundingBvn, setClearFundingBvn] = useState(false);
  const [minimumAppVersion, setMinimumAppVersion] = useState(settings.minimumAppVersion);
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(settings.maintenanceEnabled);
  const [maintenanceMessage, setMaintenanceMessage] = useState(settings.maintenanceMessage);
  const [appDownloadUrl, setAppDownloadUrl] = useState(settings.appDownloadUrl);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState("general");
  const tabs: TabItem[] = [
    { id: "general", label: "General" },
    { id: "vtu-app", label: "VTU app" },
    { id: "funding-reward-settings", label: "Funding reward settings" },
    { id: "data-pruning", label: "Data pruning" },
  ];

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveSiteSettings({
        address,
        email,
        phone,
        fundingBvn,
        clearFundingBvn,
        minimumAppVersion,
        maintenanceEnabled,
        maintenanceMessage,
        appDownloadUrl,
      });
      if (!result.ok) return setError(result.error);
      if (clearFundingBvn) setFundingBvnConfigured(false);
      else if (fundingBvn) setFundingBvnConfigured(true);
      setFundingBvn("");
      setClearFundingBvn(false);
      toast.success("Site settings saved.");
    });
  }

  return (
    <Tabs label="Site settings" tabs={tabs} value={tab} onChange={setTab}>
      {tab === "general" ? (
      <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
      <div>
        <label htmlFor="site-address" className="mb-2 block text-sm font-medium">Address</label>
        <textarea
          id="site-address"
          value={address}
          maxLength={SITE_CONTACT_LIMITS.address}
          rows={3}
          onChange={(event) => setAddress(event.target.value)}
          className={`${field} py-3`}
        />
      </div>
      <div>
        <label htmlFor="site-email" className="mb-2 block text-sm font-medium">Email</label>
        <input
          id="site-email"
          type="email"
          value={email}
          maxLength={SITE_CONTACT_LIMITS.email}
          onChange={(event) => setEmail(event.target.value)}
          className={`${field} h-11`}
        />
      </div>
      <div>
        <label htmlFor="site-phone" className="mb-2 block text-sm font-medium">Phone number</label>
        <input
          id="site-phone"
          type="tel"
          value={phone}
          maxLength={SITE_CONTACT_LIMITS.phone}
          onChange={(event) => setPhone(event.target.value)}
          className={`${field} h-11`}
        />
      </div>
      <div>
        <label htmlFor="funding-bvn" className="mb-2 block text-sm font-medium">Permanent funding BVN</label>
        <input
          id="funding-bvn"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          placeholder={fundingBvnConfigured ? "Saved — enter a new BVN to replace" : "Enter 11-digit BVN"}
          value={fundingBvn}
          maxLength={11}
          disabled={clearFundingBvn}
          onChange={(event) => setFundingBvn(event.target.value.replace(/\D/g, "").slice(0, 11))}
          className={`${field} h-11`}
          aria-describedby="funding-bvn-note"
        />
        <p id="funding-bvn-note" className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
          Used by Flutterwave and PaymentPoint when creating permanent accounts. Leave blank to keep the current BVN.
          {fundingBvnConfigured ? " A BVN is already saved." : " No BVN is currently configured."}
        </p>
        {fundingBvnConfigured && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={clearFundingBvn}
              onChange={(event) => {
                setClearFundingBvn(event.target.checked);
                if (event.target.checked) setFundingBvn("");
              }}
            />
            Clear the saved funding BVN
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] hover:bg-[#E5A720] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving..." : "Save"}
      </button>
      </section>
      ) : tab === "vtu-app" ? (
      <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
        <div>
          <label htmlFor="minimum-app-version" className="mb-2 block text-sm font-medium">Minimum app version</label>
          <input
            id="minimum-app-version"
            value={minimumAppVersion}
            maxLength={30}
            placeholder="1.2.0"
            onChange={(event) => setMinimumAppVersion(event.target.value)}
            className={`${field} h-11`}
          />
          <p className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
            Versions below this value are blocked and prompted to update. Leave blank to require no minimum version.
          </p>
        </div>
        <div>
          <label htmlFor="app-download-url" className="mb-2 block text-sm font-medium">Android app download URL</label>
          <input
            id="app-download-url"
            type="url"
            value={appDownloadUrl}
            maxLength={500}
            placeholder="https://..."
            onChange={(event) => setAppDownloadUrl(event.target.value)}
            className={`${field} h-11`}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={maintenanceEnabled}
            onChange={(event) => setMaintenanceEnabled(event.target.checked)}
          />
          Put the VTU app in maintenance mode
        </label>
        <div>
          <label htmlFor="maintenance-message" className="mb-2 block text-sm font-medium">Maintenance message</label>
          <textarea
            id="maintenance-message"
            value={maintenanceMessage}
            maxLength={500}
            rows={3}
            placeholder="We are upgrading the app. Please check back shortly."
            onChange={(event) => setMaintenanceMessage(event.target.value)}
            className={`${field} py-3`}
          />
        </div>
        {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] hover:bg-[#E5A720] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Saving..." : "Save app controls"}
        </button>
      </section>
      ) : tab === "funding-reward-settings" ? (
        <FundingPromoStackingSettings settings={promotionSettings} />
      ) : (
        <DataPruningSettingsPanel initialSettings={dataPruningSettings} />
      )}
    </Tabs>
  );
}
