import type { Metadata } from "next";
import { connection } from "next/server";
import { requirePermission } from "@/lib/admin/auth";
import { getAppDownloadRewardSettings, getAppDownloadRewardStats } from "@/lib/db/app-download-reward";
import { AppDownloadRewardManager } from "./manager";

export const metadata: Metadata = { title: "App download reward | Spur VTU" };

export default async function AppDownloadRewardPage() {
  await connection();
  await requirePermission("settings.manage");
  const [settings, stats] = await Promise.all([
    getAppDownloadRewardSettings(),
    getAppDownloadRewardStats(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          App download reward
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Reward eligible Android app users with one 1GB data bundle.
        </p>
      </header>
      <AppDownloadRewardManager settings={settings} stats={stats} />
    </div>
  );
}
