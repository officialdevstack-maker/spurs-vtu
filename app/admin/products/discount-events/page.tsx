import type { Metadata } from "next";
import { connection } from "next/server";
import { getAdminAccess, requirePermission } from "@/lib/admin/auth";
import { listPromotionEvents } from "@/lib/db/promotion-events";
import { PromotionEventsManager } from "./manager";

export const metadata: Metadata = { title: "Discount events | Spur VTU" };

export default async function DiscountEventsPage() {
  await connection();
  await requirePermission("products.view");
  const [{ permissions }, events] = await Promise.all([getAdminAccess(), listPromotionEvents()]);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Discount events</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Schedule automatic price discounts for selected customers and services. Customers don&apos;t need a code.
        </p>
      </header>
      <PromotionEventsManager events={events} canManage={permissions.has("products.manage")} />
    </div>
  );
}
