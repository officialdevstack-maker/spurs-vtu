import assert from "node:assert/strict";
import test from "node:test";
import { calculateFundingRewardKobo } from "../lib/funding-promo-calculation.ts";

test("calculates fixed rewards in whole kobo", () => {
  assert.equal(
    calculateFundingRewardKobo(
      { rewardType: "fixed", rewardValue: "25.55", maxRewardKobo: null },
      100_000n,
    ),
    2_555n,
  );
});

test("calculates percentage rewards from the net credited amount", () => {
  assert.equal(
    calculateFundingRewardKobo(
      { rewardType: "percent", rewardValue: "5", maxRewardKobo: null },
      12_345n,
    ),
    617n,
  );
});

test("rounds half-kobo rewards up and enforces the reward cap", () => {
  assert.equal(
    calculateFundingRewardKobo(
      { rewardType: "percent", rewardValue: "50", maxRewardKobo: null },
      1n,
    ),
    1n,
  );
  assert.equal(
    calculateFundingRewardKobo(
      { rewardType: "percent", rewardValue: "5", maxRewardKobo: "1234" },
      100_000n,
    ),
    1_234n,
  );
});

test("rejects reward values with more than two decimal places", () => {
  assert.throws(
    () => calculateFundingRewardKobo(
      { rewardType: "fixed", rewardValue: "1.001", maxRewardKobo: null },
      100n,
    ),
    /reward value is invalid/,
  );
});
