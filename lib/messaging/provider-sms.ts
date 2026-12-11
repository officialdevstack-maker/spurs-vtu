import "server-only";
import { pickSmsProvider } from "@/lib/db/sms";
import { NotSentError, callProviderEndpoint } from "@/lib/providers/call";
import { interpretProviderResponse, type Outcome } from "@/lib/providers/result";
import { SENDER_PATTERN, toInternational } from "@/lib/sms-purchase";

export async function sendSmsViaProvider(
  localNumbers: string[],
  message: string,
  requestId: string,
): Promise<Outcome | "unavailable"> {
  const providerId = await pickSmsProvider(null);
  if (!providerId) return "unavailable";

  const sender = process.env.SMS_SENDER_ID?.trim() || process.env.TERMII_SENDER_ID?.trim() || "SpurVTU";
  if (!SENDER_PATTERN.test(sender)) {
    console.error("[messaging] SMS sender ID is invalid", requestId);
    return "unavailable";
  }

  try {
    const response = await callProviderEndpoint(providerId, "sms", {
      sender,
      number: localNumbers.map(toInternational).join(","),
      message,
      reference: requestId,
    });
    return interpretProviderResponse(response);
  } catch (error) {
    if (error instanceof NotSentError) return "unavailable";
    console.error(
      "[messaging] SMS provider outcome unknown",
      requestId,
      error instanceof Error ? error.message : "Provider request failed",
    );
    return "pending";
  }
}
