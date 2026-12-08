import type { TxService, TxStatus } from "@/lib/dashboard-data";
import type { TransactionPlatform } from "@/lib/transaction-platform";

export type AdminTransaction = {
  id: string;
  service: TxService;
  title: string;
  /** Who made it, shown as @username */
  username: string;
  amount: number;
  direction: "debit" | "credit";
  status: TxStatus;
  /** ISO timestamp */
  at: string;
};

export type AdminOverview = {
  users: { total: number; newThisWeek: number };
  /** Total balance in VTU-managed customer wallets, in naira. */
  walletFloat: number | null;
  /** Latest recorded total across provider accounts; null when the viewer lacks gateway access. */
  providerBalance: { total: number | null; providersWithBalance: number } | null;
  today: { revenue: number; dataVolumeGb: number; transactions: number; successRate: number /* 0..1 */ };
  /** Pending and failed purchases from the last 24 hours */
  attention: { pending: number; failed: number };
  revenueByService: { label: string; amount: number }[];
  monthRevenue: number;
  transactionsByDay: { day: string; count: number }[];
  usersByDay: { day: string; count: number }[];
  transactionsByPlatform: { platform: TransactionPlatform; count: number }[];
  recent: AdminTransaction[];
};
