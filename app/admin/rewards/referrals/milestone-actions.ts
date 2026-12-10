"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import type { ReferralMilestoneSettings } from "@/lib/admin/referral-milestone";
import type { MilestoneDataOverride } from "@/lib/db/referral-milestone";
import { saveMilestoneSettings } from "@/lib/db/referral-milestone";
import { recordAudit } from "@/lib/db/audit";

export type MilestoneActionResult = { ok: true } | { ok: false; error: string };

export async function saveMilestone(input: ReferralMilestoneSettings & { dataOverrides?: MilestoneDataOverride[] }): Promise<MilestoneActionResult> {
  const admin = await requirePermission("products.manage");
  if (!input || typeof input.enabled !== "boolean" || typeof input.repeatable !== "boolean") {
    return { ok: false, error: "Check the milestone settings and try again." };
  }
  if (!Number.isInteger(input.requiredReferrals) || input.requiredReferrals < 1 || input.requiredReferrals > 100) {
    return { ok: false, error: "Required referrals must be a whole number from 1 to 100." };
  }
  if (!Number.isInteger(input.dataSizeMb) || input.dataSizeMb < 1 || input.dataSizeMb > 1_048_576) {
    return { ok: false, error: "Enter a data size from 1MB up to 1,048,576MB." };
  }
  if (input.totalCap !== null && (!Number.isInteger(input.totalCap) || input.totalCap < 1 || input.totalCap > 1_000_000)) {
    return { ok: false, error: "The total cap must be a whole number above 0, or empty for no cap." };
  }
  try {
    await saveMilestoneSettings(
      {
        enabled: input.enabled,
        requiredReferrals: input.requiredReferrals,
        dataSizeMb: input.dataSizeMb,
        repeatable: input.repeatable,
        totalCap: input.totalCap,
      },
      input.dataOverrides ?? [],
    );
    await recordAudit(admin, {
      action: "referral.milestone",
      summary: input.enabled ? "Updated referral milestone reward" : "Disabled referral milestone reward",
      meta: { ...input },
    });
    revalidatePath("/admin/rewards/bonuses");
    revalidatePath("/dashboard/referrals");
    return { ok: true };
  } catch (error) {
    console.error("[referral-milestone]", error);
    return { ok: false, error: "Something went wrong saving that. Try again." };
  }
}
