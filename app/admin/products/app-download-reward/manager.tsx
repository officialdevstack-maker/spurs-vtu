"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btnPrimary, inputClass } from "@/components/admin/modal";
import type { AppDownloadRewardSettings } from "@/lib/db/app-download-reward";
import { formatWhen } from "@/lib/format";
import { saveDownloadRewardCampaign } from "../../downloads/actions";

export function AppDownloadRewardManager({
  settings,
  stats,
}: {
  settings: AppDownloadRewardSettings;
  stats: { verified: number; claimed: number };
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [claimCap, setClaimCap] = useState(String(settings.claimCap));
  const [durationDays, setDurationDays] = useState(String(settings.durationDays));
  const [rewardType, setRewardType] = useState(settings.rewardType);
  const [rewardValue, setRewardValue] = useState(String(settings.rewardValue));
  const [rewardPercentage, setRewardPercentage] = useState(settings.rewardPercentage);
  const [dataSizeMb, setDataSizeMb] = useState(String(settings.dataSizeMb));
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
