import type { Metadata } from "next";
import { connection } from "next/server";
import { requirePermission } from "@/lib/admin/auth";
import { listGiftPlans } from "@/lib/db/admin-gift";
import { SendDataForm } from "./form";

export const metadata: Metadata = { title: "Send free data | Spur VTU" };

export default async function SendDataPage() {
  await connection();
  await requirePermission("settings.manage");
  const plans = await listGiftPlans();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Send free data
        </h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Sent at provider cost. No wallet is charged and no cashback is earned. Every send is recorded in the audit log.
        </p>
      </header>
      <SendDataForm plans={plans} />
    </div>
  );
}
