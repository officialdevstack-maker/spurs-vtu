import type { ProviderResponse } from "@/lib/providers/call";
import { readPath } from "@/lib/providers/response-map";

export type Outcome = "success" | "failed" | "pending";

const SUCCESS = new Set(["success", "successful", "completed", "complete", "delivered", "ok", "approved"]);
const FAILED = new Set(["failed", "fail", "error", "declined", "rejected", "unsuccessful", "insufficient_balance"]);
const WAITING = new Set(["pending", "processing", "queued", "initiated", "in_progress"]);

function collectText(value: unknown, parts: string[], depth = 0): void {
  if (value === null || depth > 4) return;
  if (typeof value === "string") {
    parts.push(value);
    return;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    parts.push(String(value));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, parts, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectText(item, parts, depth + 1);
    }
  }
}

/** Provider wallet/account balance errors are not delivery failures. */
export function isProviderBalanceError(data: unknown): boolean {
  const parts: string[] = [];
  collectText(data, parts);
  const text = parts.join(" ").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ");
  return (
    /insufficient (?:account )?(?:wallet )?balance/.test(text) ||
    /(?:wallet|account) balance.{0,80}(?:insufficient|fund)/.test(text) ||
    /(?:insufficient|low).{0,40}(?:provider|account|wallet).{0,20}balance/.test(text) ||
    /(?:fund|top up).{0,20}(?:your )?(?:provider|account|wallet)/.test(text)
  );
}

function statusOf(data: unknown, depth = 0): string | boolean | undefined {
  if (!data || typeof data !== "object" || depth > 2) return undefined;
  const record = data as Record<string, unknown>;
  for (const key of ["status", "Status", "state", "success"]) {
    const value = record[key];
    if (typeof value === "string" || typeof value === "boolean") return value;
  }
  return statusOf(record.data, depth + 1);
}

/** Unclear provider results stay pending so a possibly delivered order is not refunded. */
export function interpretProviderResponse(response: ProviderResponse): Outcome {
  if (isProviderBalanceError(response.data)) return "pending";
  if (response.status >= 500 || response.status === 408) return "pending";
  if (!response.ok) return "failed";
  const path = response.map?.status;
  const status = path ? readPath(response.data, path) : statusOf(response.data);
  if (status === true) return "success";
  if (status === false) return "failed";
  if (typeof status === "string") {
    const key = status.trim().toLowerCase().replace(/\s+/g, "_");
    if (SUCCESS.has(key)) return "success";
    if (FAILED.has(key)) return "failed";
    if (WAITING.has(key)) return "pending";
  }
  return "pending";
}
