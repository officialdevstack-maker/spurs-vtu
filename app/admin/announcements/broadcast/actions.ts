"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requirePermission } from "@/lib/admin/auth";
import {
  BODY_LIMIT,
  BROADCAST_PATH,
  SMS_LIMIT,
  SUBJECT_LIMIT,
  isAudience,
  isChannel,
  type Audience,
  type Channel,
} from "@/lib/admin/announcements";
import type { RecurrenceUnit } from "@/lib/broadcast-recurrence";
import { processBroadcast } from "@/lib/broadcast";
import { countAudience, createBroadcast, stopBroadcastSeries } from "@/lib/db/announcements";
import { getPackage } from "@/lib/db/packages";
import { channelAvailability } from "@/lib/messaging/send";
import { recordAudit } from "@/lib/db/audit";

export type BroadcastInput = {
  title: string;
  body: string;
  channels: Channel[];
  audience: Audience;
  packageId: string | null;
  scheduledAt?: string | null;
  recurrence?: {
    intervalCount: number;
    intervalUnit: RecurrenceUnit;
    timeZone: string;
    endsAt: string | null;
    maxOccurrences: number | null;
  } | null;
};
export type PreviewResult = { ok: true; count: number } | { ok: false; error: string };
export type SendResult = { ok: true } | { ok: false; error: string };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

async function resolveAudience(audience: unknown, packageId: unknown): Promise<{ audience: Audience; packageId: string | null } | string> {
  if (!isAudience(audience)) return "Choose who should receive this.";
  if (audience !== "package") return { audience, packageId: null };
  const id = text(packageId);
  if (!id || !(await getPackage(id))) return "Choose a package.";
  return { audience, packageId: id };
}

export async function previewAudience(audienceInput: unknown, packageInput: unknown): Promise<PreviewResult> {
  await requirePermission("announcements.manage");
  const audience = await resolveAudience(audienceInput, packageInput);
  if (typeof audience === "string") return { ok: false, error: audience };
  return { ok: true, count: await countAudience(audience.audience, audience.packageId) };
}

export async function sendBroadcast(input: BroadcastInput): Promise<SendResult> {
  const admin = await requirePermission("announcements.manage");
  if (!input || typeof input !== "object") return { ok: false, error: "Check the message and try again." };

  const title = text(input.title);
  const body = text(input.body);
  if (!title || title.length > SUBJECT_LIMIT) return { ok: false, error: `Enter a title up to ${SUBJECT_LIMIT} characters.` };
  if (!body || body.length > BODY_LIMIT) return { ok: false, error: `Enter a message up to ${BODY_LIMIT} characters.` };

  const channels = Array.isArray(input.channels) ? [...new Set(input.channels.filter(isChannel))] : [];
  if (channels.length === 0) return { ok: false, error: "Choose at least one channel." };
  const availability = await channelAvailability();
  const blocked = channels.find((channel) => !availability[channel].available);
  if (blocked) return { ok: false, error: `${blocked} isn't set up yet. Untick it and try again.` };
  if (channels.includes("sms") && body.length > SMS_LIMIT) return { ok: false, error: `SMS messages can be up to ${SMS_LIMIT} characters.` };

  const audience = await resolveAudience(input.audience, input.packageId);
  if (typeof audience === "string") return { ok: false, error: audience };

  const scheduledAtValue = text(input.scheduledAt);
  const scheduledAt = scheduledAtValue ? new Date(scheduledAtValue) : null;
  if (scheduledAt && (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) {
    return { ok: false, error: "Choose a future date and time." };
  }

  let recurrence: NonNullable<BroadcastInput["recurrence"]> | null = null;
  if (input.recurrence) {
    if (!scheduledAt) return { ok: false, error: "Choose a scheduled send time before setting recurrence." };
    const candidate = input.recurrence;
    if (!Number.isInteger(candidate.intervalCount) || candidate.intervalCount < 1 || candidate.intervalCount > 365) {
      return { ok: false, error: "Repeat interval must be between 1 and 365." };
    }
    if (!["days", "weeks", "months"].includes(candidate.intervalUnit)) {
      return { ok: false, error: "Choose a valid repeat interval." };
    }
    const timeZone = text(candidate.timeZone);
    try {
      new Intl.DateTimeFormat("en", { timeZone }).format(scheduledAt);
    } catch {
      return { ok: false, error: "Choose a valid time zone and try again." };
    }

    const endsAtValue = text(candidate.endsAt);
    const endsAt = endsAtValue ? new Date(endsAtValue) : null;
    if (endsAt && (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= scheduledAt.getTime())) {
      return { ok: false, error: "The recurrence end date must be after the first send." };
    }
    const maxOccurrences = candidate.maxOccurrences ?? null;
    if (maxOccurrences !== null && (!Number.isInteger(maxOccurrences) || maxOccurrences < 2 || maxOccurrences > 1000)) {
      return { ok: false, error: "Repeat count must be between 2 and 1000 sends." };
    }
    if (endsAt && maxOccurrences !== null) {
      return { ok: false, error: "Choose either an end date or a send limit." };
    }
    recurrence = {
      intervalCount: candidate.intervalCount,
      intervalUnit: candidate.intervalUnit,
      timeZone,
      endsAt: endsAt?.toISOString() ?? null,
      maxOccurrences,
    };
  }

  try {
    const total = await countAudience(audience.audience, audience.packageId);
    if (total === 0) return { ok: false, error: "No customers match that audience." };
    const id = randomUUID();
    const seriesId = recurrence ? randomUUID() : null;
    const status = scheduledAt ? "scheduled" : "sending";
    const anchorDay = recurrence && scheduledAt
      ? Number(new Intl.DateTimeFormat("en", { timeZone: recurrence.timeZone, day: "numeric" }).format(scheduledAt))
      : 1;
    await createBroadcast({
      id, title, body, channels, ...audience, total, createdBy: admin.sub, status, scheduledAt,
      recurrence: recurrence && seriesId ? {
        id: seriesId,
        intervalCount: recurrence.intervalCount,
        intervalUnit: recurrence.intervalUnit,
        anchorDay,
        timeZone: recurrence.timeZone,
        endsAt: recurrence.endsAt ? new Date(recurrence.endsAt) : null,
        maxOccurrences: recurrence.maxOccurrences,
      } : null,
    });
    await recordAudit(admin, {
      action: scheduledAt ? "broadcast.schedule" : "broadcast.send",
      target: id,
      summary: `${scheduledAt ? "Scheduled" : "Sent"} broadcast ${title}`,
      meta: {
        channels, audience: audience.audience, packageId: audience.packageId, total,
        scheduledAt: scheduledAt?.toISOString() ?? null, recurrence,
      },
    });
    if (!scheduledAt) after(() => processBroadcast(id));
    revalidatePath(BROADCAST_PATH);
    return { ok: true };
  } catch (error) {
    console.error("[broadcast]", error);
    return { ok: false, error: "Something went wrong sending that. Check the history before trying again." };
  }
}

export async function stopRecurringBroadcast(broadcastId: unknown): Promise<SendResult> {
  const admin = await requirePermission("announcements.manage");
  const id = text(broadcastId);
  if (!id) return { ok: false, error: "Choose a scheduled recurring broadcast." };

  try {
    const stopped = await stopBroadcastSeries(id);
    if (!stopped) return { ok: false, error: "That recurring broadcast is no longer scheduled." };
    await recordAudit(admin, { action: "broadcast.stop_recurrence", target: id, summary: "Stopped a recurring broadcast" });
    revalidatePath(BROADCAST_PATH);
    return { ok: true };
  } catch (error) {
    console.error("[broadcast]", error);
    return { ok: false, error: "Could not stop that recurring broadcast. Please try again." };
  }
}
