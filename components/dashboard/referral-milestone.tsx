"use client";

import type { MilestoneProgress } from "@/lib/admin/referral-milestone";

export function ReferralMilestone({
  enabled,
  progress,
  dataSizeMb,
  appDownloadUrl,
}: {
  enabled: boolean;
  progress: MilestoneProgress;
  dataSizeMb: number;
  appDownloadUrl: string | null;
}) {
  if (!enabled) return null;

  const rewardLabel = dataSizeMb % 1024 === 0
    ? `${dataSizeMb / 1024}GB`
    : `${dataSizeMb}MB`;
  const unlocked = progress.available > 0;
  const done = unlocked
    ? progress.required
    : progress.rewardedReferrals % progress.required;

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Free {rewardLabel}</h2>
      <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
        {unlocked
          ? `You've unlocked ${rewardLabel}. Open the Spur VTU app to claim it.`
          : `Refer ${progress.required} friends who make their first purchase. ${progress.toNext} to go. You'll claim the reward in the Spur VTU app.`}
      </p>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.required}
        aria-valuenow={done}
      >
        <div className="h-full bg-[#F2B632]" style={{ width: `${(done / progress.required) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
        {done} of {progress.required} friends
      </p>
      {appDownloadUrl && (
        <a
          href={appDownloadUrl}
          className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B] hover:bg-[#E5A720]"
        >
          Get the app
        </a>
      )}
    </section>
  );
}
