"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveReferrals } from "@/app/admin/rewards/referrals/actions";
import { saveMilestone } from "@/app/admin/rewards/referrals/milestone-actions";
import type { ReferralSettings } from "@/lib/admin/referrals";
import type { ReferralMilestoneSettings } from "@/lib/admin/referral-milestone";
import type { MilestoneDataOverride, MilestoneDataPlanOption } from "@/lib/db/referral-milestone";

const input =
  "h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60 dark:border-white/15 dark:bg-[#10262B]";

const FIELDS: { key: keyof Omit<ReferralSettings, "enabled">; label: string; hint: string }[] = [
  { key: "referrerReward", label: "Referrer reward (₦)", hint: "Cashback for the person who invited." },
  { key: "refereeReward", label: "Welcome reward (₦)", hint: "Cashback for the new customer." },
  { key: "minPurchase", label: "Minimum first purchase (₦)", hint: "Counted on what is paid from the main wallet, not cashback." },
  { key: "monthlyLimit", label: "Rewarded referrals per person per month", hint: "Past this, the referrer earns nothing more that month." },
];

export function ReferralsManager({ settings, canManage }: { settings: ReferralSettings; canManage: boolean }) {
  const [value, setValue] = useState(settings);
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveReferrals(value);
      if (result.ok) toast.success("Referral settings saved.");
      else toast.error(result.error);
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <label className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <input
          type="checkbox"
          checked={value.enabled}
          disabled={!canManage}
          onChange={(event) => setValue({ ...value, enabled: event.target.checked })}
          className="mt-1 size-4"
        />
        <span>
          <span className="block font-semibold">Referral rewards are {value.enabled ? "on" : "off"}</span>
          <span className="block text-sm text-gray-600 dark:text-[#9FB3B7]">
            When off, links still record who invited whom, but no rewards are paid. Pending referrals can be rewarded later.
          </span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1 block text-sm font-medium">{field.label}</span>
            <input
              className={input}
              type="number"
              min={0}
              step={field.key === "monthlyLimit" ? 1 : "0.01"}
              value={value[field.key]}
              disabled={!canManage}
              onChange={(event) => setValue({ ...value, [field.key]: Number(event.target.value) })}
            />
            <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">{field.hint}</span>
          </label>
        ))}
      </div>

      {canManage && (
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] outline-none hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
      )}
    </div>
  );
}

export function MilestoneManager({
  settings,
  canManage,
  dataPlanOptions,
  dataOverrides,
}: {
  settings: ReferralMilestoneSettings;
  canManage: boolean;
  dataPlanOptions: MilestoneDataPlanOption[];
  dataOverrides: MilestoneDataOverride[];
}) {
  const [value, setValue] = useState(settings);
  const [cap, setCap] = useState(settings.totalCap === null ? "" : String(settings.totalCap));
  const [planByNetwork, setPlanByNetwork] = useState<Record<string, string>>(
    Object.fromEntries(dataOverrides.map((override) => [override.networkId, override.planId])),
  );
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveMilestone({
        ...value,
        totalCap: cap.trim() === "" ? null : Number(cap),
        dataOverrides: Object.entries(planByNetwork)
          .filter(([, planId]) => planId)
          .map(([networkId, planId]) => ({ networkId, planId })),
      });
      if (result.ok) toast.success("Milestone reward saved.");
      else toast.error(result.error);
    });
  }

  const plansByNetwork = new Map<string, { name: string; plans: MilestoneDataPlanOption[] }>();
  for (const option of dataPlanOptions) {
    const network = plansByNetwork.get(option.networkId) ?? { name: option.networkName, plans: [] };
    network.plans.push(option);
    plansByNetwork.set(option.networkId, network);
  }

  return (
    <section className="max-w-2xl space-y-6 border-t border-gray-200 pt-8 dark:border-white/10">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Referral milestone reward</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Free data once a customer has referred enough friends who made their first qualifying purchase.
        </p>
      </div>

      <label className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5">
        <input
          type="checkbox"
          className="mt-1 size-4"
          checked={value.enabled}
          disabled={!canManage}
          onChange={(event) => setValue({ ...value, enabled: event.target.checked })}
        />
        <span>
          <span className="block font-semibold">Milestone reward is {value.enabled ? "on" : "off"}</span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Referrals needed</span>
          <input
            className={input}
            type="number"
            min={1}
            max={100}
            step={1}
            disabled={!canManage}
            value={value.requiredReferrals}
            onChange={(event) => setValue({ ...value, requiredReferrals: Number(event.target.value) })}
          />
          <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">Only rewarded referrals count.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Data size (MB)</span>
          <input
            className={input}
            type="number"
            min={1}
            max={1048576}
            step={1}
            disabled={!canManage}
            value={value.dataSizeMb}
            onChange={(event) => setValue({ ...value, dataSizeMb: Number(event.target.value) })}
          />
          <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">1024 MB = 1GB.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Total reward cap</span>
          <input
            className={input}
            type="number"
            min={1}
            step={1}
            disabled={!canManage}
            value={cap}
            onChange={(event) => setCap(event.target.value)}
          />
          <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">Across all customers. Empty means no cap.</span>
        </label>
        <label className="flex items-start gap-2 self-center text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={value.repeatable}
            disabled={!canManage}
            onChange={(event) => setValue({ ...value, repeatable: event.target.checked })}
          />
          Repeatable: earn again for every {value.requiredReferrals} referrals
        </label>
      </div>

      <div>
        <h3 className="text-sm font-medium">Per-network data plan overrides</h3>
        <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">
          Leave a network on the configured data size, or select a specific active data plan for that network.
        </p>
        {plansByNetwork.size > 0 ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[...plansByNetwork.entries()].map(([networkId, network]) => (
              <label key={networkId} className="block">
                <span className="mb-1 block text-sm">{network.name}</span>
                <select
                  className={input}
                  value={planByNetwork[networkId] ?? ""}
                  disabled={!canManage}
                  onChange={(event) =>
                    setPlanByNetwork((current) => ({ ...current, [networkId]: event.target.value }))
                  }
                >
                  <option value="">Use configured data size ({value.dataSizeMb} MB)</option>
                  {network.plans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>{plan.label}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">No active data plans are available.</p>
        )}
      </div>

      {canManage && (
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] outline-none hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save milestone"}
        </button>
      )}
    </section>
  );
}
