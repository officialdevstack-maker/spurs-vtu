import "server-only";
import type { ApiContext } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import type { PurchaseResult } from "@/lib/data-purchase";
import type { TransactionPlatform } from "@/lib/transaction-platform";

export function purchaseResponse(reference: string, result: PurchaseResult, platform: TransactionPlatform): Response {
  if (result.ok) return apiOk({ reference, status: result.status, message: result.message, platform });
  if (result.pin) return apiError("pin_required", result.error, 403);
  return apiError("purchase_failed", result.error, 422);
}

export function purchaseOptions(ctx: ApiContext, body: Record<string, unknown>, request: Request) {
  const platform: TransactionPlatform =
    ctx.kind === "user" ? "app" : request.headers.get("x-spurs-platform")?.trim().toLowerCase() === "bot" ? "bot" : "api";
  if (ctx.kind === "key") return { options: { skipPin: true, platform }, extra: {} };
  return {
    options: { platform },
    extra: {
      pin: body.pin,
      useCashback: body.useCashback === true,
      promoCode: typeof body.promoCode === "string" ? body.promoCode : undefined,
      skipNetworkCheck: body.skipNetworkCheck === true,
    },
  };
}
