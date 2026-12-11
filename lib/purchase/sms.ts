import "server-only";
import { getSmsSettings, pickSmsProvider } from "@/lib/db/sms";
import { normalizePhone } from "@/lib/phone";
import { MAX_MESSAGE, SENDER_PATTERN, parseSmsRecipients, smsPages, smsPrice, toInternational } from "@/lib/sms-purchase";
import type { PurchaseResult } from "@/lib/data-purchase";
import type { TransactionPlatform } from "@/lib/transaction-platform";
import type { PurchaseUser } from "@/lib/purchase/data";
import { executePurchase, INVALID_PURCHASE, openPurchase, purchaseFail, REFERENCE } from "@/lib/purchase/execute";

const MAX_RAW_RECIPIENTS = 10_000;
const MAX_RECIPIENT_TEXT = 32_000;
const round2 = (value: number) => Math.round(value * 100) / 100;

function platformSender(): string {
  return process.env.SMS_SENDER_ID?.trim() || process.env.TERMII_SENDER_ID?.trim() || "SpurVTU";
}

export async function runSmsPurchase(
  user: PurchaseUser,
  input: unknown,
  options: { skipPin?: boolean; platform?: TransactionPlatform } = {},
): Promise<PurchaseResult> {
  if (!input || typeof input !== "object") return purchaseFail(INVALID_PURCHASE);
  const { message, recipients, reference, useCashback, promoCode, pin } = input as Record<string, unknown>;
  if (
    typeof message !== "string" ||
    !message.trim() ||
    message.trim().length > MAX_MESSAGE ||
    typeof reference !== "string" ||
    !REFERENCE.test(reference) ||
    (typeof recipients !== "string" && !Array.isArray(recipients))
  ) return purchaseFail(INVALID_PURCHASE);
  if (
    (typeof recipients === "string" && recipients.length > MAX_RECIPIENT_TEXT) ||
    (Array.isArray(recipients) &&
      (recipients.length > MAX_RAW_RECIPIENTS || recipients.some((value) => typeof value !== "string")))
  ) return purchaseFail(INVALID_PURCHASE);

  const sender = platformSender();
  if (!SENDER_PATTERN.test(sender)) return purchaseFail("Bulk SMS sender ID isn't configured correctly.");

  const opened = await openPurchase("sms", user.sub, reference, pin, options);
  if ("result" in opened) return opened.result;

  const settings = await getSmsSettings();
  if (!settings.enabled || settings.unitPrice <= 0) return purchaseFail("Bulk SMS isn't available right now.");

  const parsed = parseSmsRecipients(recipients as string | string[]);
  if (parsed.invalid || parsed.numbers.length === 0) {
    return purchaseFail("Check the phone numbers. Each must be an 11-digit Nigerian mobile number.");
  }
  if (parsed.numbers.length > settings.maxRecipients) {
    return purchaseFail(`You can send to up to ${settings.maxRecipients} numbers at a time.`);
  }

  const providerId = await pickSmsProvider(null);
  if (!providerId) return purchaseFail("Bulk SMS can't be sent right now. Please try again later.");

  const text = message.trim();
  const pages = smsPages(text);
  const price = smsPrice(parsed.numbers.length, pages, settings.unitPrice);
  const cost = smsPrice(parsed.numbers.length, pages, settings.unitCost);
  const recipient = `${parsed.numbers.length} recipient${parsed.numbers.length === 1 ? "" : "s"}`;

  return executePurchase({
    service: "sms",
    platform: options.platform ?? "web",
    reference,
    user,
    useCashback: useCashback === true,
    price,
    cost,
    title: `Bulk SMS to ${parsed.numbers.length} number${parsed.numbers.length === 1 ? "" : "s"}`,
    detail: `${pages} page${pages === 1 ? "" : "s"} · ${recipient}`,
    networkId: null,
    planId: null,
    providerId,
    phone: normalizePhone(parsed.numbers[0]),
    recipient,
    providerService: "sms",
    providerVars: {
      sender,
      number: parsed.numbers.map(toInternational).join(","),
      message: text,
      reference,
    },
    actualCost: (result) => {
      if (!result.data || typeof result.data !== "object" || Array.isArray(result.data)) return null;
      const units = (result.data as Record<string, unknown>).units;
      return typeof units === "number" && Number.isFinite(units) && units >= 0
        ? round2(units * settings.unitCost)
        : null;
    },
    promoCode: typeof promoCode === "string" && promoCode.trim() ? promoCode : null,
  });
}
