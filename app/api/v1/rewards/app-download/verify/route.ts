import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import { verifyAppInstallation } from "@/lib/app-check";
import {
  getAppDownloadRewardSettings,
  recordAppDownloadRewardInstallation,
} from "@/lib/db/app-download-reward";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;

  const verification = await verifyAppInstallation(request, auth.ctx.customerId);
  if (!verification.ok) {
    if (verification.reason === "unavailable") {
      return apiError("service_unavailable", "App verification is temporarily unavailable.", 503);
    }
    return apiError("app_verification_failed", "Register this app installation and try again.", 403);
  }

  try {
    const settings = await getAppDownloadRewardSettings();
    const startsAt = settings.startsAt ? new Date(settings.startsAt).getTime() : null;
    const endsAt = settings.endsAt ? new Date(settings.endsAt).getTime() : null;
    const now = Date.now();
    if (!settings.enabled || startsAt === null || now < startsAt || endsAt === null || now >= endsAt) {
      return apiError("campaign_inactive", "The app reward is not active right now.", 409);
    }

    await recordAppDownloadRewardInstallation(auth.ctx.customerId, verification.appId, settings.startsAt!);
    return apiOk({ verified: true, verifiedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[api] app download reward verification", error);
    return apiError("server_error", "Could not verify this app. Try again.", 500);
  }
}
