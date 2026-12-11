import "server-only";
import { randomUUID } from "node:crypto";
import { normalizePhone, PHONE_PATTERN } from "@/lib/phone";
import type { ChannelAvailability, Recipient } from "@/lib/admin/announcements";
import { pushConfigured, pushToCustomer } from "@/lib/push";
import { pickSmsProvider } from "@/lib/db/sms";
import { sendSmsViaProvider } from "@/lib/messaging/provider-sms";

const TIMEOUT_MS = 10_000;

export async function channelAvailability(): Promise<ChannelAvailability> {
  const email = !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;
  const provider = await pickSmsProvider(null);
  return {
    system: { available: true },
    email: email ? { available: true } : { available: false, reason: "Set RESEND_API_KEY and MAIL_FROM to turn this on." },
    sms: provider
      ? { available: true }
      : {
          available: false,
          reason: "Enable and configure an SMS provider endpoint in Admin → Gateways → Providers. For Bilalsadasub, save the endpoint API key with the Token prefix.",
        },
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

export async function deliverSmsBatch(
  phones: string[],
  text: string,
  requestId: string,
): Promise<{ sent: number; failed: number; pending: number }> {
  if (phones.length === 0) return { sent: 0, failed: 0, pending: 0 };
  const outcome = await sendSmsViaProvider(phones, text, requestId);
  return {
    sent: outcome === "success" ? phones.length : 0,
    failed: outcome === "pending" || outcome === "success" ? 0 : phones.length,
    pending: outcome === "pending" ? phones.length : 0,
  };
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
      const outcome = await sendSmsViaProvider([phone], body, requestId);
      if (outcome === "success") return "sent";
      if (outcome === "pending") return "pending";
      return "failed";
    }
    if (channel === "push") return await pushToCustomer(recipient.id, { title: subject, body });
    return "failed";
  } catch (error) {
    console.error(`[messaging] ${channel} delivery failed`, recipient.id, error instanceof Error ? error.message : error);
    return "failed";
  }
}
