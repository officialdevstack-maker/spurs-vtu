import "server-only";
import { createHash } from "node:crypto";
import { isRegisteredAppInstallation } from "@/lib/db/app-installations";

type AppInstallationResult =
  | { ok: true; appId: string }
  | { ok: false; reason: "missing" | "invalid" | "unavailable" };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function verifyAppInstallation(
  request: Request,
  customerId: string,
): Promise<AppInstallationResult> {
  const installationId = request.headers.get("X-VTU-Install-ID")?.trim();
  if (!installationId) return { ok: false, reason: "missing" };
  if (!UUID_PATTERN.test(installationId)) return { ok: false, reason: "invalid" };

  const installationIdHash = createHash("sha256").update(installationId.toLowerCase()).digest("hex");
  try {
    const registered = await isRegisteredAppInstallation(installationIdHash, customerId);
    if (!registered) return { ok: false, reason: "invalid" };
    return { ok: true, appId: "temporary-install-registration" };
  } catch (error) {
    console.error("[app-installation] registration lookup failed", error);
    return { ok: false, reason: "unavailable" };
  }
}
