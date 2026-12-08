import type { Metadata } from "next";
import { connection } from "next/server";
import { getAdminAccess, requirePermission } from "@/lib/admin/auth";
import { listPromos } from "@/lib/db/promotions";
import { listPromotionEvents } from "@/lib/db/promotion-events";
import { DiscountsManager } from "./manager";

export const metadata: Metadata = { title: "Discounts | Spur VTU" };

export default async function DiscountsPage() {
  await connection();
  await requirePermission("products.view");
  const [{ permissions }, promos, events] = await Promise.all([
    getAdminAccess(),
    listPromos(),
    listPromotionEvents(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Discounts</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Codes are entered by the customer, one per purchase. Automatic discounts apply to eligible customers, use the
          best matching offer, and don&apos;t stack with codes. Cashback still applies to the discounted price.
        </p>
      </header>
      <DiscountsManager promos={promos} events={events} canManage={permissions.has("products.manage")} />
    </div>
  );
}
