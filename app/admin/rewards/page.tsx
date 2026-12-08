import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminAccess } from "@/lib/admin/auth";
import { REWARD_PAGES } from "@/lib/admin/rewards";

export default async function RewardsPage() {
  await connection();
  const { permissions } = await getAdminAccess();
  const page = REWARD_PAGES.find((item) =>
    item.tabs.some((tab) => permissions.has(tab.permission)),
  );
  if (!page) notFound();
  redirect(page.href);
}
