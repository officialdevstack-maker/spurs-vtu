import { createHash } from "node:crypto";
import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk, readJson } from "@/lib/api/response";
import { hitRateLimit } from "@/lib/db/api-keys";
import { registerAppInstallation } from "@/lib/db/app-installations";

const RATE_WINDOW_SECONDS = 60;
const RATE_LIMIT = 10;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;

  const body = await readJson(request);
  if (
    !body ||
    typeof body.installationId !== "string" ||
    !UUID_PATTERN.test(body.installationId) ||
    typeof body.appVersion !== "string" ||
    body.appVersion.length < 1 ||
    body.appVersion.length > 32 ||
    typeof body.osVersion !== "string" ||
    body.osVersion.length < 1 ||
    body.osVersion.length > 40
  ) {
    return apiError("invalid_request", "Send a valid installation ID and app version.", 400);
  }

  try {
    const customerHash = createHash("sha256").update(auth.ctx.customerId).digest("hex");
    const rateCount = await hitRateLimit(`app-install:${customerHash}`, RATE_WINDOW_SECONDS);
    if (rateCount > RATE_LIMIT) {
      return apiError("rate_limited", "Too many app registration attempts. Try again shortly.", 429, {
        "Retry-After": String(RATE_WINDOW_SECONDS),
      });
    }

    await registerAppInstallation({
      installationIdHash: createHash("sha256").update(body.installationId.toLowerCase()).digest("hex"),
      customerId: auth.ctx.customerId,
      appVersion: body.appVersion,
      osVersion: body.osVersion,
    });

    return apiOk({ registered: true });
  } catch (error) {
    console.error("[api] app installation registration", error);
    return apiError("server_error", "Could not register this app installation.", 500);
  }
}
