"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSiteSettings } from "@/app/admin/settings/actions";
import { SITE_CONTACT_LIMITS, type SiteContact } from "@/lib/admin/site-settings";

const field =
  "w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";

export function SiteSettingsManager({ contact }: { contact: SiteContact }) {
  const [address, setAddress] = useState(contact.address);
  const [email, setEmail] = useState(contact.email);
  const [phone, setPhone] = useState(contact.phone);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveSiteSettings({ address, email, phone });
      if (!result.ok) return setError(result.error);
      toast.success("Site contact details saved.");
    });
  }

  return (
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
  );
}
