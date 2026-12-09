import "server-only";
import { createHash } from "node:crypto";
import { hitRateLimit } from "@/lib/db/api-keys";
import { pickCableVerifyProvider } from "@/lib/db/cable";
import { callProviderEndpoint } from "@/lib/providers/call";
import { interpretProviderResponse } from "@/lib/providers/result";
import { findName, mappedText } from "@/lib/providers/response-map";

export type SmartcardLookup =
  | { status: "found"; name: string }
  | { status: "invalid" }
  | { status: "unavailable" }
  | { status: "rate_limited" };

const SMARTCARD_LOOKUP_LIMIT = 20;
const SMARTCARD_LOOKUP_WINDOW_SECONDS = 60;

export async function lookupSmartcard(
  operatorId: string,
  smartcard: string,
  customerId: string,
  preferredProviderId: string | null = null,
): Promise<SmartcardLookup> {
  const providerId = await pickCableVerifyProvider(preferredProviderId);
  if (!providerId) return { status: "unavailable" };

  const customerHash = createHash("sha256").update(customerId).digest("hex");
  const count = await hitRateLimit(`cable-verify:${customerHash}`, SMARTCARD_LOOKUP_WINDOW_SECONDS);
  if (count > SMARTCARD_LOOKUP_LIMIT) return { status: "rate_limited" };

  try {
    const result = await callProviderEndpoint(providerId, "cable_verify", { smartcard, operator: operatorId });
    const outcome = interpretProviderResponse(result);
    if (result.ok && outcome !== "failed") {
      const name = mappedText(result, "name") ?? (result.map?.name ? null : findName(result.data));
      if (name) return { status: "found", name };
      console.warn("[cable-lookup] Provider answered without a customer name", providerId);
      return { status: "unavailable" };
    }
    if (outcome === "failed" && ![401, 403, 429].includes(result.status)) return { status: "invalid" };
    return { status: "unavailable" };
  } catch (error) {
    console.error("[cable-lookup] Lookup did not complete", providerId, error);
    return { status: "unavailable" };
  }
}
