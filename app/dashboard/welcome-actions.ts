"use server";

import { revalidatePath } from "next/cache";
import { requireSpursUser } from "@/lib/spurs";
import { markWelcomeSeen as saveSeen } from "@/lib/db/announcements";

export async function markWelcomeSeen(version: number): Promise<boolean> {
  const user = await requireSpursUser();
  if (!Number.isSafeInteger(version) || version < 1) return false;
  try {
    await saveSeen(user.sub, version);
    revalidatePath("/dashboard");
    return true;
  } catch (error) {
    console.error("[welcome] Could not mark as seen", error);
    return false;
  }
}
