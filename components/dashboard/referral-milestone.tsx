"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { claimReferralMilestone } from "@/app/dashboard/referrals/milestone-actions";
import type { MilestoneProgress } from "@/lib/admin/referral-milestone";
import type { MilestoneNetwork } from "@/lib/db/referral-milestone";

export function ReferralMilestone({
  enabled,
  progress,
  networks,
  dataSizeMb,
}: {
  enabled: boolean;
  progress: MilestoneProgress;
  networks: MilestoneNetwork[];
  dataSizeMb: number;
}) {
  const [networkId, setNetworkId] = useState("");
  const [pending, startTransition] = useTransition();

  const rewardLabel = dataSizeMb % 1024 === 0
    ? `${dataSizeMb / 1024}GB`
    : `${dataSizeMb}MB`;
  const percent = progress.required > 0
    ? Math.min(100, ((progress.rewardedReferrals % progress.required) || (progress.rewardedReferrals ? progress.required : 0)) / progress.required * 100)
    : 0;

  function claim() {
    startTransition(async () => {
      const result = await claimReferralMilestone(networkId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }

  if (!enabled) return null;

  return (
    <section className="rounded-2xl border border-[#F2B632]/50 bg-[#FFF8E1] p-6 dark:border-[#F2B632]/30 dark:bg-[#F2B632]/10">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#80630F] dark:text-[#D9C48A]">Referral milestone</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold">
            {progress.rewardedReferrals} of {progress.required} rewarded referrals
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div className="h-full rounded-full bg-[#F2B632]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
            {progress.available > 0
              ? `${rewardLabel} is ready to claim${progress.available > 1 ? ` (${progress.available} rewards)` : ""}.`
              : progress.toNext > 0
                ? `${progress.toNext} more ${progress.toNext === 1 ? "rewarded referral" : "rewarded referrals"} for ${rewardLabel}.`
                : "All available milestone rewards have been claimed."}
          </p>
        </div>

        {progress.available > 0 && (
          <div className="flex min-w-52 flex-col gap-2">
            <select
              className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none dark:border-white/15 dark:bg-[#10262B]"
              value={networkId}
              onChange={(event) => setNetworkId(event.target.value)}
            >
              <option value="">Choose network</option>
              {networks.map((network) => (
                <option key={network.id} value={network.id}>{network.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={claim}
              disabled={pending || !networkId}
              className="h-10 rounded-xl bg-[#12343B] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#F2B632] dark:text-[#12343B]"
            >
              {pending ? "Claiming…" : `Claim ${rewardLabel}`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
