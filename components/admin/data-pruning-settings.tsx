"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDataPruningSettings } from "@/app/admin/settings/actions";
import {
  PRUNE_CATEGORIES,
  PRUNE_MAX_DAYS,
  PRUNE_MIN_DAYS,
  type DataPruningSettings,
  type PruneCategory,
} from "@/lib/admin/data-pruning";

export function DataPruningSettingsPanel({ initialSettings }: { initialSettings: DataPruningSettings }) {
  const [settings, setSettings] = useState(initialSettings);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function update(id: PruneCategory, patch: Partial<DataPruningSettings[PruneCategory]>) {
    setSettings((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveDataPruningSettings(settings);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Data pruning settings saved.");
    });
  }

  return (
    <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
      <div>
        <h2 className="text-lg font-semibold">Scheduled data pruning</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Enabled rules run daily when <code>/api/cron/prune-data</code> is called. Retention is set per category;
          every rule starts disabled.
        </p>
      </div>

      <div className="divide-y divide-gray-200 dark:divide-white/10">
        {PRUNE_CATEGORIES.map((category) => {
          const rule = settings[category.id];
          return (
            <div key={category.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
              <div>
                <label htmlFor={`prune-${category.id}`} className="font-medium">{category.label}</label>
                <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">{category.description}</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  id={`prune-${category.id}`}
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(event) => update(category.id, { enabled: event.target.checked })}
                />
                Enable
              </label>
              <label className="flex items-center gap-2 text-sm">
                Keep
                <input
                  type="number"
                  min={PRUNE_MIN_DAYS}
                  max={PRUNE_MAX_DAYS}
                  step={1}
                  value={rule.retentionDays}
                  onChange={(event) => update(category.id, { retentionDays: Number(event.target.value) })}
                  className="h-10 w-24 rounded-lg border border-gray-300 px-3 text-sm dark:border-white/15"
                  aria-label={`${category.label} retention in days`}
                />
                days
              </label>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm dark:border-white/10 dark:bg-white/5">
        <p className="font-medium">Protected data</p>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Account pruning skips staff, accounts with positive wallet or cashback balances, active funding accounts, and
          accounts with pending or unresolved activity. Transaction pruning only removes old successful or failed
          transactions that have no wallet/cashback ledger, payment, reward-claim, pending-webhook, or unresolved
          reconciliation links. The append-only audit log is never pruned. Login sessions are managed outside VTU.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] hover:bg-[#E5A720] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving..." : "Save pruning settings"}
      </button>
    </section>
  );
}
