import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk, readJson } from "@/lib/api/response";
import { claimReferralMilestone } from "@/lib/referral-milestone";
import { verifyAppInstallation } from "@/lib/app-check";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "purchase");
  if (!auth.ok) return auth.response;

  const verification = await verifyAppInstallation(request, auth.ctx.customerId);
  if (!verification.ok) {
    if (verification.reason === "unavailable") {
      return apiError("service_unavailable", "App verification is temporarily unavailable.", 503);
    }
    return apiError("app_verification_failed", "Register this app installation and try again.", 403);
  }

  const body = await readJson(request);
  const networkId = typeof body?.networkId === "string" ? body.networkId.trim() : "";
  if (!/^[a-z0-9-]{1,40}$/.test(networkId)) {
    return apiError("invalid_request", "Choose a network.", 400);
  }
  const result = await claimReferralMilestone(auth.ctx.customerId, networkId);
  return result.ok
    ? apiOk({ status: result.status, message: result.message })
    : apiError("purchase_failed", result.error, 422);
}
