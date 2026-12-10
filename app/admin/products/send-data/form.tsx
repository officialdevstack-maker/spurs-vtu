"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { btnPrimary, inputClass } from "@/components/admin/modal";
import { formatNaira } from "@/lib/format";
import type { GiftPlan } from "@/lib/db/admin-gift";
import { sendGift } from "./actions";

export function SendDataForm({ plans }: { plans: GiftPlan[] }) {
  const [reference, setReference] = useState(() => crypto.randomUUID());
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [planId, setPlanId] = useState("");
  const [note, setNote] = useState("");
  const [skipCheck, setSkipCheck] = useState(false);
  const [pending, startTransition] = useTransition();

  const networks = [...new Set(plans.map((plan) => plan.networkName))];
  const selected = plans.find((plan) => plan.id === planId);

  function submit() {
    startTransition(async () => {
      const result = await sendGift({
        customer,
        phone,
        planId,
        note,
        reference,
        skipNetworkCheck: skipCheck,
      });
      if (result.ok) {
        toast.success(result.message);
        setReference(crypto.randomUUID());
        setPhone("");
        setNote("");
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Record against customer</span>
        <input
          className={inputClass()}
          value={customer}
          onChange={(event) => setCustomer(event.target.value)}
          placeholder="Username, email, phone or Spurs ID"
        />
        <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">
          This customer sees the gift in their history.
        </span>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Phone number to receive the data</span>
        <input
          className={inputClass()}
          inputMode="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="0803 123 4567"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Plan</span>
        <select className={inputClass()} value={planId} onChange={(event) => setPlanId(event.target.value)}>
          <option value="">Choose a plan</option>
          {networks.map((network) => (
            <optgroup key={network} label={network}>
              {plans.filter((plan) => plan.networkName === network).map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {selected && (
          <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">
            Costs you {formatNaira(selected.cost)}.
          </span>
        )}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Reason</span>
        <input
          className={inputClass()}
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Compensation for failed order"
        />
        <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">Saved in the audit log.</span>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={skipCheck} onChange={(event) => setSkipCheck(event.target.checked)} />
        Skip network check (for ported numbers)
      </label>

      <button
        type="button"
        className={btnPrimary}
        disabled={pending || !customer || !phone || !planId || !note}
        onClick={submit}
      >
        {pending ? "Sending…" : "Send data"}
      </button>
    </section>
  );
}
