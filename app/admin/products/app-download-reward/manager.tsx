"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btnPrimary, inputClass } from "@/components/admin/modal";
import type {
  AppDownloadRewardDataOverride,
  AppDownloadRewardDataPlanOption,
  AppDownloadRewardSettings,
} from "@/lib/db/app-download-reward";
import { formatWhen } from "@/lib/format";
import { saveDownloadRewardCampaign } from "../../downloads/actions";

export function AppDownloadRewardManager({
  settings,
  stats,
  dataPlanOptions,
  dataOverrides,
}: {
  settings: AppDownloadRewardSettings;
  stats: { verified: number; claimed: number };
  dataPlanOptions: AppDownloadRewardDataPlanOption[];
  dataOverrides: AppDownloadRewardDataOverride[];
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [claimCap, setClaimCap] = useState(String(settings.claimCap));
  const [durationDays, setDurationDays] = useState(String(settings.durationDays));
  const [rewardType, setRewardType] = useState(settings.rewardType);
  const [rewardValue, setRewardValue] = useState(String(settings.rewardValue));
  const [rewardPercentage, setRewardPercentage] = useState(settings.rewardPercentage);
  const [dataSizeMb, setDataSizeMb] = useState(String(settings.dataSizeMb));
  const [minimumPurchase, setMinimumPurchase] = useState(String(settings.minimumPurchase));
  const [scheduledStartsAt, setScheduledStartsAt] = useState(toLocalDateTime(settings.scheduledStartsAt));
  const [scheduledEndsAt, setScheduledEndsAt] = useState(toLocalDateTime(settings.scheduledEndsAt));
  const [dataPlanByNetwork, setDataPlanByNetwork] = useState<Record<string, string>>(
    Object.fromEntries(dataOverrides.map((override) => [override.networkId, override.planId])),
  );
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveDownloadRewardCampaign({
        enabled,
        claimCap: Number(claimCap),
        durationDays: Number(durationDays),
        rewardType,
        rewardValue: Number(rewardValue),
        rewardPercentage,
        dataSizeMb: Number(dataSizeMb),
        minimumPurchase: Number(minimumPurchase),
        scheduledStartsAt: toTimestamp(scheduledStartsAt),
        scheduledEndsAt: toTimestamp(scheduledEndsAt),
        dataOverrides: Object.entries(dataPlanByNetwork)
          .filter(([, planId]) => planId)
          .map(([networkId, planId]) => ({ networkId, planId })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.warning) setError(result.warning);
      router.refresh();
    });
  }

  const card = "rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5";
  const muted = "text-gray-600 dark:text-[#9FB3B7]";
  const plansByNetwork = new Map<string, { name: string; plans: AppDownloadRewardDataPlanOption[] }>();
  for (const option of dataPlanOptions) {
    const network = plansByNetwork.get(option.networkId) ?? { name: option.networkName, plans: [] };
    network.plans.push(option);
    plansByNetwork.set(option.networkId, network);
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}

      <section className={card}>
        <h2 className="font-semibold">Campaign overview</h2>
        <p className={`mt-1 text-sm ${muted}`}>
          Customers verify the official app and complete a successful in-app purchase before claiming the configured
          reward.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 p-4 dark:border-white/10">
            <p className={`text-sm ${muted}`}>Verified app users</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{stats.verified.toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-gray-200 p-4 dark:border-white/10">
            <p className={`text-sm ${muted}`}>Rewards reserved or delivered</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {stats.claimed.toLocaleString()} / {settings.claimCap.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold">Campaign settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Reward type</span>
            <select
              className={inputClass()}
              value={rewardType}
              onChange={(event) => {
                const next = event.target.value;
                if (next === "cashback" || next === "wallet" || next === "airtime" || next === "data") {
                  setRewardType(next);
                  if (next !== "cashback" && next !== "wallet") setRewardPercentage(false);
                }
              }}
            >
              <option value="cashback">Cashback</option>
              <option value="wallet">Main wallet credit</option>
              <option value="airtime">Airtime</option>
              <option value="data">Data</option>
            </select>
          </label>
          {rewardType !== "data" ? (
            <label className="block">
              <span className="mb-1 block text-sm font-medium">
                {rewardType === "airtime"
                  ? "Airtime amount (naira)"
                  : rewardPercentage
                    ? "Reward percentage (%)"
                    : "Reward amount (naira)"}
              </span>
              <input
                className={inputClass()}
                type="number"
                min={0.01}
                max={rewardPercentage ? 100 : 1_000_000}
                step={0.01}
                required
                value={rewardValue}
                onChange={(event) => setRewardValue(event.target.value)}
              />
              {(rewardType === "cashback" || rewardType === "wallet") && (
                <span className={`mt-1 block text-xs ${muted}`}>
                  {rewardPercentage ? "Enter a percentage from 0 to 100." : "Enter a fixed naira amount."}
                </span>
              )}
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Data size (MB)</span>
              <input
                className={inputClass()}
                type="number"
                min={1}
                max={1_048_576}
                step={1}
                required
                value={dataSizeMb}
                onChange={(event) => setDataSizeMb(event.target.value)}
              />
              <span className={`mt-1 block text-xs ${muted}`}>Customers choose their network when claiming.</span>
            </label>
          )}
        </div>
        {rewardType === "data" && (
          <div className="mt-4">
            <h3 className="text-sm font-medium">Per-network data plan overrides</h3>
            <p className={`mt-1 text-xs ${muted}`}>
              Leave a network on the campaign data size, or select a specific active data plan for that network.
            </p>
            {plansByNetwork.size ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[...plansByNetwork.entries()].map(([networkId, network]) => (
                  <label key={networkId} className="block">
                    <span className="mb-1 block text-sm">{network.name}</span>
                    <select
                      className={inputClass()}
                      value={dataPlanByNetwork[networkId] ?? ""}
                      onChange={(event) =>
                        setDataPlanByNetwork((current) => ({ ...current, [networkId]: event.target.value }))
                      }
                    >
                      <option value="">Use campaign data size ({dataSizeMb} MB)</option>
                      {network.plans.map((plan) => (
                        <option key={plan.planId} value={plan.planId}>{plan.label}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : (
              <p className={`mt-2 text-sm ${muted}`}>No active data plans are available to configure.</p>
            )}
          </div>
        )}
        {(rewardType === "cashback" || rewardType === "wallet") && (
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rewardPercentage}
              onChange={(event) => setRewardPercentage(event.target.checked)}
            />
            Set amount as a percentage of the qualifying purchase
          </label>
        )}
        {(rewardType === "airtime" || rewardType === "data") && (
          <p className={`mt-3 text-sm ${muted}`}>
            Customers select their mobile network. Airtime is delivered to their registered phone number.
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Maximum reward claims</span>
            <input
              className={inputClass()}
              type="number"
              min={1}
              max={1_000_000}
              step={1}
              required
              value={claimCap}
              onChange={(event) => setClaimCap(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Campaign duration (days)</span>
            <input
              className={inputClass()}
              type="number"
              min={1}
              max={365}
              step={1}
              required
              value={durationDays}
              onChange={(event) => setDurationDays(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Minimum qualifying purchase (naira)</span>
            <input
              className={inputClass()}
              type="number"
              min={0}
              max={1_000_000}
              step={0.01}
              required
              value={minimumPurchase}
              onChange={(event) => setMinimumPurchase(event.target.value)}
            />
            <span className={`mt-1 block text-xs ${muted}`}>
              A zero amount allows any successful in-app purchase to qualify.
            </span>
          </label>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Scheduled start (optional)</span>
            <input
              className={inputClass()}
              type="datetime-local"
              value={scheduledStartsAt}
              onChange={(event) => setScheduledStartsAt(event.target.value)}
            />
            <span className={`mt-1 block text-xs ${muted}`}>
              Leave blank to start when the campaign is enabled.
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Scheduled end (optional)</span>
            <input
              className={inputClass()}
              type="datetime-local"
              value={scheduledEndsAt}
              onChange={(event) => setScheduledEndsAt(event.target.value)}
            />
            <span className={`mt-1 block text-xs ${muted}`}>
              Leave blank to end after the campaign duration. If both schedule fields are set, the end time overrides the duration.
            </span>
          </label>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          Enable the campaign
        </label>
        {settings.endsAt && (
          <p className={`mt-4 text-sm ${muted}`}>
            Current campaign window ends {formatWhen(settings.endsAt)}. Disable and re-enable to start a new window;
            customers can still claim only once.
          </p>
        )}
        <p className={`mt-4 text-sm ${muted}`}>
          App verification also needs Firebase App Check configured on the server with
          <code className="mx-1">FIREBASE_SERVICE_ACCOUNT_JSON</code> and
          <code className="mx-1">FIREBASE_APP_CHECK_APP_ID</code>.
        </p>
        <button type="button" className={`${btnPrimary} mt-4`} disabled={pending} onClick={save}>
          {pending ? "Saving..." : "Save reward campaign"}
        </button>
      </section>
    </div>
  );
}

function toLocalDateTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function toTimestamp(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}
