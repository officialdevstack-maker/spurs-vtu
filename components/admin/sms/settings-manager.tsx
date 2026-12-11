"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateSmsSettings } from "@/app/admin/products/sms/actions";
import { btnPrimary } from "@/components/admin/modal";
import type { SmsSettings } from "@/lib/db/sms";

const field =
  "h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";

export function SmsSettingsManager({ settings, canManage }: { settings: SmsSettings; canManage: boolean }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [unitCost, setUnitCost] = useState(String(settings.unitCost));
  const [unitPrice, setUnitPrice] = useState(String(settings.unitPrice));
  const [maxRecipients, setMaxRecipients] = useState(String(settings.maxRecipients));
  const [senderId, setSenderId] = useState(settings.senderId);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const result = await updateSmsSettings({
        enabled,
        unitCost: unitCost.trim() === "" ? NaN : Number(unitCost),
        unitPrice: unitPrice.trim() === "" ? NaN : Number(unitPrice),
        maxRecipients: maxRecipients.trim() === "" ? NaN : Number(maxRecipients),
        senderId,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Bulk SMS settings saved.");
      router.refresh();
    });
  }

  return (
    <section className="max-w-3xl space-y-5 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">Pricing and availability</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Prices are per SMS page. Messages over one page are charged per recipient and page.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium">
          Platform sender ID
          <input
            type="text"
            maxLength={11}
            disabled={!canManage}
            value={senderId}
            onChange={(event) => setSenderId(event.target.value)}
            className={`${field} mt-1`}
          />
          <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">3–11 letters or numbers; the sender must be approved by your provider.</span>
        </label>
        <label className="block text-sm font-medium">
          Provider cost per page (₦)
          <input
            type="number"
            min="0"
            step="0.01"
            disabled={!canManage}
            value={unitCost}
            onChange={(event) => setUnitCost(event.target.value)}
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Customer price per page (₦)
          <input
            type="number"
            min="0"
            step="0.01"
            disabled={!canManage}
            value={unitPrice}
            onChange={(event) => setUnitPrice(event.target.value)}
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Maximum recipients
          <input
            type="number"
            min="1"
            max="1000"
            step="1"
            disabled={!canManage}
            value={maxRecipients}
            onChange={(event) => setMaxRecipients(event.target.value)}
            className={`${field} mt-1`}
          />
        </label>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={enabled}
          disabled={!canManage}
          onChange={(event) => setEnabled(event.target.checked)}
          className="size-4"
        />
        Available to customers
      </label>
      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
      {canManage && (
        <button type="button" className={btnPrimary} disabled={pending} onClick={save}>
          {pending ? "Saving..." : "Save settings"}
        </button>
      )}
    </section>
  );
}
