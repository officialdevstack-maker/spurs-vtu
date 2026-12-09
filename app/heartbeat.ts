"use server";

import { requireSpursUser } from "@/lib/spurs";
import { touchLastSeen } from "@/lib/db/customers";

export async function heartbeat(): Promise<void> {
  const user = await requireSpursUser();
  await touchLastSeen(user.sub);
}
