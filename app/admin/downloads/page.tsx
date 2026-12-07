import type { Metadata } from "next";
import { connection } from "next/server";
import { requirePermission } from "@/lib/admin/auth";
import { getAppDownloadRewardSettings, getAppDownloadRewardStats } from "@/lib/db/app-download-reward";
import { getDownloadTotals, listReleases, listVideos } from "@/lib/db/downloads";
import { DownloadsManager } from "./manager";

export const metadata: Metadata = { title: "App downloads | Spur VTU" };

export default async function AdminDownloadsPage() {
  await connection();
  await requirePermission("settings.manage");
  const [releases, videos, downloadTotals, rewardSettings, rewardStats] = await Promise.all([
    listReleases(),
    listVideos(),
    getDownloadTotals(),
    getAppDownloadRewardSettings(),
    getAppDownloadRewardStats(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">App downloads</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Manage S3 APK releases for future use and help videos shown on the public download page.
          The current APK is served from <code>public/downloads/spur-vtu.apk</code>.
        </p>
      </header>
      <DownloadsManager
        releases={releases}
        videos={videos}
        downloadTotals={downloadTotals}
        rewardSettings={rewardSettings}
        rewardStats={rewardStats}
      />
    </div>
  );
}
