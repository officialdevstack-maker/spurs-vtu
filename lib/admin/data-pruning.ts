export const PRUNE_MIN_DAYS = 7;
export const PRUNE_MAX_DAYS = 3650;

export const PRUNE_CATEGORIES = [
  { id: "accounts", label: "Inactive customer accounts", description: "Inactive customer accounts and their local data; staff, accounts with balances, active funding accounts, and unresolved activity stay." },
  { id: "transactions", label: "Transaction history", description: "Old successful or failed transactions; pending, unresolved, and ledger-linked records stay." },
  { id: "notifications", label: "Read notifications", description: "Only read notifications are removed; unread notifications stay." },
  { id: "webhookDeliveries", label: "Webhook logs", description: "Old provider events and completed or failed outbound deliveries; pending deliveries stay." },
  { id: "broadcasts", label: "Broadcast history", description: "Finished, failed, or cancelled broadcasts; scheduled and in-progress broadcasts stay." },
  { id: "deviceTokens", label: "Stale device tokens", description: "Push tokens unused during the retention period. VTU does not store login sessions." },
  { id: "supportTickets", label: "Closed support tickets", description: "Closed tickets and their messages; open and answered tickets stay." },
  { id: "activityEvents", label: "Activity log events", description: "Customer, API, and scheduled-job activity entries." },
] as const;

export type PruneCategory = (typeof PRUNE_CATEGORIES)[number]["id"];
export type RetentionRule = { enabled: boolean; retentionDays: number };
export type DataPruningSettings = Record<PruneCategory, RetentionRule>;

export const DEFAULT_DATA_PRUNING_SETTINGS: DataPruningSettings = {
  accounts: { enabled: false, retentionDays: 365 },
  transactions: { enabled: false, retentionDays: 365 },
  notifications: { enabled: false, retentionDays: 90 },
  webhookDeliveries: { enabled: false, retentionDays: 90 },
  broadcasts: { enabled: false, retentionDays: 90 },
  deviceTokens: { enabled: false, retentionDays: 180 },
  supportTickets: { enabled: false, retentionDays: 365 },
  activityEvents: { enabled: false, retentionDays: 90 },
};

export function parseDataPruningSettings(value: unknown): DataPruningSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const settings = {} as DataPruningSettings;

  for (const { id } of PRUNE_CATEGORIES) {
    const rule = input[id];
    if (rule === undefined && (id === "accounts" || id === "transactions")) {
      settings[id] = DEFAULT_DATA_PRUNING_SETTINGS[id];
      continue;
    }
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) return null;
    const candidate = rule as Record<string, unknown>;
    if (
      typeof candidate.enabled !== "boolean" ||
      typeof candidate.retentionDays !== "number" ||
      !Number.isInteger(candidate.retentionDays) ||
      candidate.retentionDays < PRUNE_MIN_DAYS ||
      candidate.retentionDays > PRUNE_MAX_DAYS
    ) return null;
    settings[id] = { enabled: candidate.enabled, retentionDays: candidate.retentionDays };
  }

  return settings;
}
