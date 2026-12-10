"use server";

import { revalidatePath } from "next/cache";
import { requireSpursUser } from "@/lib/spurs";
import { claimMilestone, type ClaimResult } from "@/lib/db/referral-milestone";

export async function claimReferralMilestone(networkId: unknown): Promise<ClaimResult> {
  const user = await requireSpursUser();
  if (typeof networkId !== "string" || !/^[a-z0-9-]{1,40}$/.test(networkId)) {
    return { ok: false, error: "Choose a network." };
  }
  const result = await claimMilestone(user.sub, networkId, "web");
  if (result.ok) revalidatePath("/dashboard/referrals");
  return result;
}
