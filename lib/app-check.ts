import "server-only";
import { getAppCheck } from "firebase-admin/app-check";
import { getFirebaseAdminApp } from "@/lib/firebase-admin";

type AppCheckResult =
  | { ok: true; appId: string }
  | { ok: false; reason: "missing" | "not_configured" | "invalid" };

export async function verifyAppCheckRequest(request: Request): Promise<AppCheckResult> {
  const token = request.headers.get("X-Firebase-AppCheck")?.trim();
  if (!token) return { ok: false, reason: "missing" };

  const expectedAppId = process.env.FIREBASE_APP_CHECK_APP_ID?.trim();
  const app = getFirebaseAdminApp("spur-vtu-app-check");
  if (!expectedAppId || !app) return { ok: false, reason: "not_configured" };

  try {
    const decoded = await getAppCheck(app).verifyToken(token);
    if (decoded.appId !== expectedAppId) return { ok: false, reason: "invalid" };
    return { ok: true, appId: decoded.appId };
  } catch (error) {
    console.warn(
      "[app-download-reward] App Check token verification failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    return { ok: false, reason: "invalid" };
  }
}
