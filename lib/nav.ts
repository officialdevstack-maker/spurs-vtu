import {
  Gift,
  LayoutDashboard,
  Package,
  Receipt,
  Smartphone,
  Tv,
  Wallet,
  Wifi,
  Zap,
  Users,
  KeyRound,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/admin/permissions";

export type NavChild = {
  label: string;
  href: string;
  exact?: boolean;
  permission?: Permission;
  permissions?: Permission[];
};
export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  permission?: Permission;
  /** Sub-pages. The parent becomes an expandable row instead of a link. */
  children?: NavChild[];
};
export type NavGroup = { id: string; label: string; collapsible?: boolean; items: NavItem[] };

/** Edit routes and labels here; the sidebar renders whatever is in this list. */
export const NAV: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, exact: true },
    ],
  },
  {
    id: "services",
    label: "Services",
    collapsible: true,
    items: [
      { label: "Airtime", href: "/dashboard/airtime", icon: Smartphone },
      { label: "Data", href: "/dashboard/data", icon: Wifi },
      { label: "Cable TV", href: "/dashboard/cable", icon: Tv },
      { label: "Electricity", href: "/dashboard/electricity", icon: Zap },
      { label: "Bulk SMS", href: "/dashboard/bulk-sms", icon: MessageSquareText },
    ],
  },
  {
    id: "finances",
    label: "Finances",
    items: [
      { label: "Fund wallet", href: "/fund-wallet", icon: Wallet },
      { label: "Transactions", href: "/dashboard/transactions", icon: Receipt },
      { label: "Packages", href: "/dashboard/packages", icon: Package },
      { label: "Cashback", href: "/dashboard/bonus", icon: Gift },
      { label: "Refer & earn", href: "/dashboard/referrals", icon: Users },
      { label: "API", href: "/dashboard/api", icon: KeyRound },
    ],
  },
];