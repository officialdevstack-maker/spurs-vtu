import "server-only";
import { randomUUID } from "node:crypto";
import { normalizePhone, PHONE_PATTERN } from "@/lib/phone";
import type { ChannelAvailability, Recipient } from "@/lib/admin/announcements";
import { pushConfigured, pushToCustomer } from "@/lib/push";
import { getSmsSettings, getTermiiCredentials, pickSmsProvider } from "@/lib/db/sms";
import { sendSmsViaProvider } from "@/lib/messaging/provider-sms";

const TIMEOUT_MS = 10_000;
const TERMII_CONCURRENCY = 10;

export async function channelAvailability(): Promise<ChannelAvailability> {
  const email = !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;
  const [settings, provider] = await Promise.all([getSmsSettings(), pickSmsProvider(null)]);
  const sms = (settings.hasTermiiApiKey && !!settings.senderId) || !!provider;
  return {
    system: { available: true },
    email: email ? { available: true } : { available: false, reason: "Set RESEND_API_KEY and MAIL_FROM to turn this on." },
    sms: sms
      ? { available: true }
      : { available: false, reason: "Configure a Bulk SMS provider endpoint or Termii credentials in Admin → Products → Bulk SMS." },
    push: pushConfigured()
      ? { available: true }
      : {
          available: false,
          reason: "Set FIREBASE_SERVICE_ACCOUNT_JSON for app push, or all VAPID variables for browser push.",
        },
  };
}

async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}

export { sendEmail };

async function sendSms(
  phone: string,
  text: string,
  credentials: { apiKey: string; senderId: string },
): Promise<void> {
  const response = await fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: `234${phone.slice(1)}`,
      from: credentials.senderId,
      sms: text,
      type: "plain",
      channel: "generic",
      api_key: credentials.apiKey,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
}

async function sendSmsWithFallback(phone: string, text: string, requestId: string): Promise<"sent" | "failed" | "pending"> {
  const outcome = await sendSmsViaProvider([phone], text, requestId);
  if (outcome === "success") return "sent";
  if (outcome === "pending") return "pending";
  const credentials = await getTermiiCredentials();
  const apiKey = credentials.apiKey;
  if (!apiKey) throw new Error("Termii SMS is not configured");
  await sendSms(phone, text, { apiKey, senderId: credentials.senderId });
  return "sent";
}

export async function deliverSmsBatch(
  phones: string[],
  text: string,
  requestId: string,
): Promise<{ sent: number; failed: number; pending: number }> {
  if (phones.length === 0) return { sent: 0, failed: 0, pending: 0 };
  const outcome = await sendSmsViaProvider(phones, text, requestId);
  if (outcome === "success") return { sent: phones.length, failed: 0, pending: 0 };
  if (outcome === "pending") return { sent: 0, failed: 0, pending: phones.length };
  const credentials = await getTermiiCredentials();
  const apiKey = credentials.apiKey;
  if (!apiKey) {
    return { sent: 0, failed: phones.length, pending: 0 };
  }

  const counts = { sent: 0, failed: 0, pending: 0 };
  for (let index = 0; index < phones.length; index += TERMII_CONCURRENCY) {
    const results = await Promise.allSettled(
      phones
        .slice(index, index + TERMII_CONCURRENCY)
        .map((phone) => sendSms(phone, text, { apiKey, senderId: credentials.senderId })),
    );
    for (const result of results) counts[result.status === "fulfilled" ? "sent" : "failed"] += 1;
  }
  return counts;
}

export async function deliver(
  channel: "email" | "sms" | "push",
  recipient: Recipient,
  subject: string,
  body: string,
  requestId: string = randomUUID(),
): Promise<"sent" | "failed" | "pending" | "skipped"> {
  try {
    if (channel === "email") {
      if (!recipient.email) return "skipped";
      await sendEmail(recipient.email, subject, body);
      return "sent";
    }
    if (channel === "sms") {
      const phone = normalizePhone(recipient.phone ?? "");
      if (!PHONE_PATTERN.test(phone)) return "skipped";
      return await sendSmsWithFallback(phone, body, requestId);
    }
    if (channel === "push") return await pushToCustomer(recipient.id, { title: subject, body });
    return "failed";
  } catch (error) {
    console.error(`[messaging] ${channel} delivery failed`, recipient.id, error instanceof Error ? error.message : error);
    return "failed";
  }
}
