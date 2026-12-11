import type { TxService, TxStatus } from "@/lib/dashboard-data";
import type { TransactionPlatform } from "@/lib/transaction-platform";

export const HISTORY_PAGE_SIZE = 20;

export const STATUS_OPTIONS: { id: TxStatus | "all"; label: string }[] = [
  { id: "all", label: "All statuses" },
  { id: "success", label: "Successful" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed" },
];

export const SERVICE_OPTIONS: { id: TxService | "all"; label: string }[] = [
  { id: "all", label: "All services" },
  { id: "airtime", label: "Airtime" },
  { id: "data", label: "Data" },
  { id: "cable", label: "Cable TV" },
  { id: "electricity", label: "Electricity" },
  { id: "sms", label: "Bulk SMS" },
  { id: "wallet", label: "Wallet" },
];

export const PLATFORM_OPTIONS: { id: TransactionPlatform | "all"; label: string }[] = [
  { id: "all", label: "All platforms" },
  { id: "app", label: "App" },
  { id: "api", label: "API" },
  { id: "bot", label: "Bot" },
  { id: "admin", label: "Admin gift" },
  { id: "web", label: "Web" },
];

export const DIRECTION_OPTIONS: { id: "all" | "debit" | "credit"; label: string }[] = [
  { id: "all", label: "All transaction types" },
  { id: "debit", label: "Purchases" },
  { id: "credit", label: "Wallet credits" },
];

export type HistoryDays = "all" | "7" | "30" | "90";

export const HISTORY_DAYS_OPTIONS: { id: HistoryDays; label: string }[] = [
  { id: "all", label: "Any date" },
  { id: "7", label: "Last 7 days" },
  { id: "30", label: "Last 30 days" },
  { id: "90", label: "Last 90 days" },
];

export type HistoryParams = {
  q?: string | string[];
  status?: string | string[];
  service?: string | string[];
  platform?: string | string[];
  direction?: string | string[];
  days?: string | string[];
  page?: string | string[];
};

export type HistoryQuery = {
  query: string;
  status: TxStatus | "all";
  service: TxService | "all";
  platform: TransactionPlatform | "all";
  direction: "all" | "debit" | "credit";
  days: "all" | "7" | "30" | "90";
  page: number;
};

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));

export function parseHistoryParams(params: HistoryParams): HistoryQuery {
  return parseHistoryParamsWithOptions(params, false);
}

export function parseAdminHistoryParams(params: HistoryParams): HistoryQuery {
  return parseHistoryParamsWithOptions(params, true);
}

function parseHistoryParamsWithOptions(params: HistoryParams, admin: boolean): HistoryQuery {
  const status = single(params.status);
  const service = single(params.service);
  const platform = single(params.platform);
  const direction = single(params.direction);
  const days = single(params.days);
  const page = Number.parseInt(single(params.page), 10);
  return {
    query: single(params.q).trim().slice(0, 100),
    status: STATUS_OPTIONS.some((o) => o.id === status) ? (status as HistoryQuery["status"]) : "all",
    service: SERVICE_OPTIONS.some((o) => o.id === service) ? (service as HistoryQuery["service"]) : "all",
    platform: admin ? (PLATFORM_OPTIONS.find((o) => o.id === platform)?.id ?? "all") : "all",
    direction: admin ? (DIRECTION_OPTIONS.find((o) => o.id === direction)?.id ?? "all") : "all",
    days: admin ? (HISTORY_DAYS_OPTIONS.find((o) => o.id === days)?.id ?? "all") : "all",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function historyHref(basePath: string, q: HistoryQuery, page: number): string {
  const params = new URLSearchParams();
  if (q.query) params.set("q", q.query);
  if (q.status !== "all") params.set("status", q.status);
  if (q.service !== "all") params.set("service", q.service);
  if (q.platform !== "all") params.set("platform", q.platform);
  if (q.direction !== "all") params.set("direction", q.direction);
  if (q.days !== "all") params.set("days", q.days);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
