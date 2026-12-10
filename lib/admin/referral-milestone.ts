export type ReferralMilestoneSettings = {
  enabled: boolean;
  requiredReferrals: number;
  dataSizeMb: number;
  repeatable: boolean;
  totalCap: number | null;
};

export type MilestoneProgress = {
  required: number;
  rewardedReferrals: number;
  claimed: number;
  available: number;
  toNext: number;
};

export function milestoneProgress(
  settings: Pick<ReferralMilestoneSettings, "requiredReferrals" | "repeatable">,
  rewardedReferrals: number,
  claimed: number,
): MilestoneProgress {
  const earned = Math.floor(rewardedReferrals / settings.requiredReferrals);
  const cappedEarned = settings.repeatable ? earned : Math.min(earned, 1);
  const remainder = rewardedReferrals % settings.requiredReferrals;
  return {
    required: settings.requiredReferrals,
    rewardedReferrals,
    claimed,
    available: Math.max(0, cappedEarned - claimed),
    toNext: cappedEarned > claimed
      ? 0
      : Math.max(1, settings.requiredReferrals - remainder),
  };
}
