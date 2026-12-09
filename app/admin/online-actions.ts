"use server";

import { requirePermission } from "@/lib/admin/auth";
import { getOnlineSnapshot } from "@/lib/db/online-users";

export async function fetchOnline() {
  await requirePermission("customers.view");
  return getOnlineSnapshot();
}
