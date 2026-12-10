"use server";

import { revalidatePath } from "next/cache";
import { requireSpursUser } from "@/lib/spurs";
import { claimReferralMilestone, type MilestoneClaimResult } from "@/lib/referral-milestone";

export async function claimMilestoneReward(networkId: unknown): Promise<MilestoneClaimResult> {
  const user = await requireSpursUser();
  if (typeof networkId !== "string" || !/^[a-z0-9-]{1,40}$/.test(networkId)) {
    return { ok: false, error: "Choose a network." };
  }
  const result = await claimReferralMilestone(user.sub, networkId, "web");
  if (result.ok) revalidatePath("/dashboard/referrals");
  return result;
}
