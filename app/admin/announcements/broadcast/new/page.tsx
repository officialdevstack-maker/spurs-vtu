import type { Metadata } from "next";
import { connection } from "next/server";
import { BroadcastManager } from "@/components/admin/announcements/broadcast-manager";
import { requirePermission } from "@/lib/admin/auth";
import { listPackages } from "@/lib/db/packages";
import { channelAvailability } from "@/lib/messaging/send";

export const metadata: Metadata = { title: "New broadcast | Spur VTU" };

export default async function NewBroadcastPage() {
  await connection();
  await requirePermission("announcements.manage");
  const packages = await listPackages();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">New broadcast</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">Compose and schedule a message to your customers.</p>
      </header>
      <BroadcastManager
        history={[]}
        availability={await channelAvailability()}
        packages={packages.map((p) => ({ id: p.id, name: p.name }))}
        mode="new"
      />
    </div>
  );
}
