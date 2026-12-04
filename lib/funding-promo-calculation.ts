export type FundingRewardCalculation = {
  rewardType: "fixed" | "percent";
  rewardValue: string;
  maxRewardKobo: string | null;
};

const HUNDRED = BigInt(100);
const PERCENT_SCALE = BigInt(10_000);
const PERCENT_ROUNDING = BigInt(5_000);

function decimalHundredths(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Funding promotion reward value is invalid.");
  return BigInt(match[1]) * HUNDRED + BigInt((match[2] ?? "").padEnd(2, "0"));
}

export function calculateFundingRewardKobo(
  promo: FundingRewardCalculation,
  basisKobo: bigint,
): bigint {
  const value = decimalHundredths(promo.rewardValue);
  let reward = promo.rewardType === "fixed"
    ? value
    : (basisKobo * value + PERCENT_ROUNDING) / PERCENT_SCALE;
  if (promo.maxRewardKobo !== null) {
    const cap = BigInt(promo.maxRewardKobo);
    if (reward > cap) reward = cap;
  }
  return reward;
}
