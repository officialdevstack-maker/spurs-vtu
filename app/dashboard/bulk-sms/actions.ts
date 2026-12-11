"use server";

import { requireSpursUser } from "@/lib/spurs";
import type { PurchaseResult } from "@/lib/data-purchase";
import { runSmsPurchase } from "@/lib/purchase/sms";

export async function purchaseSms(input: unknown): Promise<PurchaseResult> {
  const user = await requireSpursUser();
  return runSmsPurchase(user, input);
}
