import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk, readJson } from "@/lib/api/response";
import { claimReferralMilestone } from "@/lib/referral-milestone";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "purchase");
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  const networkId = typeof body?.networkId === "string" ? body.networkId.trim() : "";
  if (!/^[a-z0-9-]{1,40}$/.test(networkId)) {
    return apiError("invalid_request", "Choose a network.", 400);
  }
  const result = await claimReferralMilestone(auth.ctx.customerId, networkId, "app");
  return result.ok
    ? apiOk({ message: result.message, transactionId: result.transactionId ?? null })
    : apiError("purchase_failed", result.error, 422);
}
