import Link from "next/link";
import { ArrowRight, CreditCard, Megaphone, Network, Package, Receipt, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Permission } from "@/lib/admin/permissions";

const LINKS: { label: string; text: string; href: string; icon: LucideIcon; permission: Permission }[] = [
  { label: "User management", text: "Find and support accounts", href: "/admin/users", icon: Users, permission: "customers.view" },
  { label: "Products", text: "Manage plans and availability", href: "/admin/products", icon: Package, permission: "products.view" },
  { label: "Providers", text: "Manage service providers", href: "/admin/gateways/providers", icon: Network, permission: "gateways.manage" },
  { label: "Provider balances", text: "Review provider funds and alerts", href: "/admin/gateways/balances", icon: Wallet, permission: "gateways.manage" },
  { label: "Transactions", text: "Review purchases and payments", href: "/admin/transactions/list", icon: Receipt, permission: "transactions.view" },
  { label: "Announcements", text: "Send notices to customers", href: "/admin/announcements", icon: Megaphone, permission: "announcements.manage" },
  { label: "Payment gateways", text: "Configure wallet funding", href: "/admin/gateways/payment", icon: CreditCard, permission: "gateways.manage" },
];

export function AdminQuickLinks({ permissions }: { permissions: Permission[] }) {
  const links = LINKS.filter((item) => permissions.includes(item.permission));
  if (links.length === 0) return null;

  return (
    <section aria-labelledby="admin-manage">
      <header className="mb-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-gray-500 dark:text-[#9FB3B7]">Shortcuts</p>
        <h2 id="admin-manage" className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold">Quick access</h2>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map(({ label, text, href, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex h-full items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm outline-none transition hover:-translate-y-0.5 hover:border-[#F2B632]/70 hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#12343B] motion-reduce:transform-none motion-reduce:transition-none dark:border-white/10 dark:bg-white/5 dark:hover:border-[#F2B632]/40 dark:focus-visible:ring-[#F2B632] sm:p-5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gray-100 text-[#12343B] transition-colors group-hover:bg-[#F2B632] dark:bg-white/10 dark:text-[#EEF3F4] dark:group-hover:text-[#12343B]">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-gray-600 dark:text-[#9FB3B7]">{text}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-1 dark:text-[#9FB3B7]" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
