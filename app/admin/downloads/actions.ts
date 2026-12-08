"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { REWARD_PATHS } from "@/lib/admin/rewards";
import { recordAudit } from "@/lib/db/audit";
import { saveAppDownloadRewardSettings } from "@/lib/db/app-download-reward";
import * as db from "@/lib/db/downloads";
import { APK_MIME, MAX_APK_BYTES, extractYoutubeId } from "@/lib/downloads";
import { inspectApkObject, presignApkUpload, promoteApkObject, removeObject } from "@/lib/storage";

export type DownloadsResult = { ok: true; warning?: string } | { ok: false; error: string };
export type PrepareResult = { ok: true; url: string; key: string } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isAppRewardType = (value: unknown): value is "cashback" | "wallet" | "airtime" | "data" =>
  value === "cashback" || value === "wallet" || value === "airtime" || value === "data";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPLOAD_KEY = /^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.apk$/i;

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function parseScheduledTimestamp(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return undefined;
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime()) ? undefined : timestamp.toISOString();
}

function parseDataOverrides(value: unknown): { networkId: string; planId: string }[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const overrides: { networkId: string; planId: string }[] = [];
  const networks = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.networkId !== "string" ||
      !candidate.networkId.trim() ||
      candidate.networkId.length > 100 ||
      typeof candidate.planId !== "string" ||
      !candidate.planId.trim() ||
      candidate.planId.length > 100 ||
      networks.has(candidate.networkId)
    ) {
      return null;
    }
    networks.add(candidate.networkId);
    overrides.push({ networkId: candidate.networkId, planId: candidate.planId });
  }
  return overrides;
}

function refreshDownloads(): void {
  revalidatePath("/admin/downloads");
  revalidatePath(REWARD_PATHS.appDownloadReward);
  revalidatePath("/download");
}

export async function saveDownloadRewardCampaign(input: {
  enabled: unknown;
  claimCap: unknown;
  durationDays: unknown;
  rewardType: unknown;
  rewardValue: unknown;
  rewardPercentage: unknown;
  dataSizeMb: unknown;
  minimumPurchase: unknown;
  scheduledStartsAt: unknown;
  scheduledEndsAt: unknown;
  dataOverrides: unknown;
}): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  const scheduledStartsAt = parseScheduledTimestamp(input?.scheduledStartsAt);
  const scheduledEndsAt = parseScheduledTimestamp(input?.scheduledEndsAt);
  const dataOverrides = parseDataOverrides(input?.dataOverrides);
  if (
    typeof input?.enabled !== "boolean" ||
    typeof input?.claimCap !== "number" ||
    !Number.isSafeInteger(input.claimCap) ||
    input.claimCap < 1 ||
    input.claimCap > 1_000_000 ||
    typeof input?.durationDays !== "number" ||
    !Number.isSafeInteger(input.durationDays) ||
    input.durationDays < 1 ||
    input.durationDays > 365 ||
    !isAppRewardType(input?.rewardType) ||
    typeof input?.rewardValue !== "number" ||
    !Number.isFinite(input.rewardValue) ||
    input.rewardValue <= 0 ||
    input.rewardValue > 1_000_000 ||
    typeof input?.rewardPercentage !== "boolean" ||
    (input.rewardPercentage && input.rewardValue > 100) ||
    (input.rewardPercentage && input.rewardType !== "cashback" && input.rewardType !== "wallet") ||
    (input.rewardType === "airtime" && !Number.isSafeInteger(input.rewardValue)) ||
    typeof input?.dataSizeMb !== "number" ||
    !Number.isSafeInteger(input.dataSizeMb) ||
    input.dataSizeMb < 1 ||
    input.dataSizeMb > 1_048_576 ||
    typeof input?.minimumPurchase !== "number" ||
    !Number.isFinite(input.minimumPurchase) ||
    input.minimumPurchase < 0 ||
    input.minimumPurchase > 1_000_000 ||
    Math.abs(input.minimumPurchase * 100 - Math.round(input.minimumPurchase * 100)) > 1e-8 ||
    scheduledStartsAt === undefined ||
    scheduledEndsAt === undefined ||
    (scheduledEndsAt !== null &&
      new Date(scheduledEndsAt).getTime() <=
        (scheduledStartsAt === null ? Date.now() : new Date(scheduledStartsAt).getTime())) ||
    dataOverrides === null
  ) {
    return fail("Check the reward, purchase minimum, schedule, data plan overrides and campaign limits.");
  }

  try {
    await saveAppDownloadRewardSettings({
      enabled: input.enabled,
      claimCap: input.claimCap,
      durationDays: input.durationDays,
      rewardType: input.rewardType,
      rewardValue: input.rewardValue,
      rewardPercentage: input.rewardPercentage,
      dataSizeMb: input.dataSizeMb,
      minimumPurchase: input.minimumPurchase,
      scheduledStartsAt,
      scheduledEndsAt,
      dataOverrides,
    });
    await recordAudit(admin, {
      action: "app_download_reward.update",
      target: "main",
      summary: `${input.enabled ? "Enabled" : "Disabled"} the app reward campaign`,
      meta: {
        enabled: input.enabled,
        claimCap: input.claimCap,
        durationDays: input.durationDays,
        rewardType: input.rewardType,
        rewardValue: input.rewardValue,
        rewardPercentage: input.rewardPercentage,
        dataSizeMb: input.dataSizeMb,
        minimumPurchase: input.minimumPurchase,
        scheduledStartsAt,
        scheduledEndsAt,
        dataPlanOverrideCount: dataOverrides.length,
      },
    });
    refreshDownloads();
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not update app reward campaign", error);
    return fail("Could not save the reward campaign. Try again.");
  }
}

export async function prepareApkUpload(input: { name: unknown; size: unknown }): Promise<PrepareResult> {
  await requirePermission("settings.manage");
  const name = clean(input?.name);
  const size = input?.size;
  if (!name.toLowerCase().endsWith(".apk")) return fail("Choose an .apk file.");
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0 || size > MAX_APK_BYTES) {
    return fail(`The file must be no larger than ${MAX_APK_BYTES / 1024 / 1024} MB.`);
  }

  try {
    const key = `uploads/${randomUUID()}.apk`;
    return { ok: true, key, url: await presignApkUpload(key) };
  } catch (error) {
    console.error("[downloads] Could not prepare APK upload", error);
    return fail("File storage isn't set up. Check the S3 settings.");
  }
}

export async function saveRelease(input: {
  key: unknown;
  version: unknown;
  notes: unknown;
  activate: unknown;
}): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  const key = typeof input?.key === "string" ? input.key : "";
  const version = clean(input?.version);
  const notes = typeof input?.notes === "string" ? input.notes.trim() : "";
  if (!UPLOAD_KEY.test(key)) return fail("That upload isn't valid. Try uploading again.");
  if (!/^\d+\.\d+\.\d+$/.test(version) || version.length > 30) {
    return fail("Enter a version such as 1.0.01.");
  }
  if (notes.length > 2000) return fail("Release notes can be up to 2,000 characters.");
  if (typeof input?.activate !== "boolean") return fail("Choose whether to publish this version.");

  try {
    const upload = await inspectApkObject(key);
    if (!upload) return fail("We couldn't find the uploaded file. Try uploading again.");
    if (upload.contentType !== APK_MIME || upload.size <= 0 || upload.size > MAX_APK_BYTES) {
      try {
        await removeObject(key);
      } catch (error) {
        console.error("[downloads] Could not remove invalid upload", key, error);
        return fail("The uploaded file is invalid, and temporary file cleanup failed. Contact support.");
      }
      return fail("The uploaded APK must be no larger than 200 MB.");
    }

    const id = randomUUID();
    const finalKey = `apk/${randomUUID()}.apk`;
    let promoted = false;
    try {
      await promoteApkObject(key, finalKey);
      promoted = true;
      await db.createRelease({
        id,
        version,
        notes,
        key: finalKey,
        size: upload.size,
        active: input.activate,
      });
      await recordAudit(admin, {
        action: "app_release.create",
        target: id,
        summary: `Uploaded app version ${version}`,
        meta: { size: upload.size },
      });
      refreshDownloads();
    } catch (error) {
      console.error("[downloads] Could not save release", error);
      let cleanupFailed = false;
      if (promoted) {
        try {
          await removeObject(finalKey);
        } catch (cleanupError) {
          cleanupFailed = true;
          console.error("[downloads] Could not remove failed release object", finalKey, cleanupError);
        }
      }
      try {
        await removeObject(key);
      } catch (cleanupError) {
        cleanupFailed = true;
        console.error("[downloads] Could not remove temporary upload", key, cleanupError);
      }
      return fail(
        cleanupFailed
          ? "The release could not be saved, and uploaded file cleanup failed. Contact support."
          : "Something went wrong saving that. Try again.",
      );
    }

    try {
      await removeObject(key);
    } catch (error) {
      console.error("[downloads] Could not remove temporary upload", key, error);
      return { ok: true, warning: "Release saved, but temporary file cleanup failed. Contact support." };
    }
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not verify uploaded APK", error);
    return fail("We couldn't verify the uploaded file. Check storage settings and try again.");
  }
}

export async function setReleaseActive(id: string, active: boolean): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !UUID.test(id) || typeof active !== "boolean") {
    return fail("That change isn't valid. Refresh the page.");
  }
  try {
    if (!(await db.setReleaseActive(id, active))) return fail("That release no longer exists.");
    await recordAudit(admin, {
      action: "app_release.toggle",
      target: id,
      summary: `${active ? "Published" : "Hid"} an app release`,
      meta: { active },
    });
    refreshDownloads();
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not update release visibility", error);
    return fail("Something went wrong. Try again.");
  }
}

export async function removeRelease(id: string): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That change isn't valid. Refresh the page.");
  try {
    const key = await db.deleteRelease(id);
    if (!key) return fail("That release no longer exists.");

    let warning: string | undefined;
    try {
      await removeObject(key);
    } catch (error) {
      console.error("[downloads] Could not remove deleted release file", key, error);
      warning = "Release deleted, but its APK file could not be removed. Contact support.";
    }
    await recordAudit(admin, { action: "app_release.delete", target: id, summary: "Deleted an app release" });
    refreshDownloads();
    return warning ? { ok: true, warning } : { ok: true };
  } catch (error) {
    console.error("[downloads] Could not delete release", error);
    return fail("Something went wrong. Try again.");
  }
}

export async function addVideo(input: { title: unknown; link: unknown; description: unknown }): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  const title = clean(input?.title);
  const description = clean(input?.description);
  const youtubeId = extractYoutubeId(typeof input?.link === "string" ? input.link : "");
  if (!title || title.length > 100) return fail("Enter a title up to 100 characters.");
  if (description.length > 300) return fail("The description can be up to 300 characters.");
  if (!youtubeId) return fail("Paste a valid YouTube link.");

  try {
    await db.createVideo({ title, description, youtubeId });
    await recordAudit(admin, { action: "download_video.create", target: youtubeId, summary: `Added video ${title}` });
    refreshDownloads();
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not add help video", error);
    return fail("Something went wrong. Try again.");
  }
}

export async function setVideoActive(id: string, active: boolean): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !UUID.test(id) || typeof active !== "boolean") {
    return fail("That change isn't valid. Refresh the page.");
  }
  try {
    if (!(await db.setVideoActive(id, active))) return fail("That video no longer exists.");
    await recordAudit(admin, {
      action: "download_video.toggle",
      target: id,
      summary: `${active ? "Showed" : "Hid"} a video`,
      meta: { active },
    });
    refreshDownloads();
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not update help video visibility", error);
    return fail("Something went wrong. Try again.");
  }
}

export async function removeVideo(id: string): Promise<DownloadsResult> {
  const admin = await requirePermission("settings.manage");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That change isn't valid. Refresh the page.");
  try {
    if (!(await db.deleteVideo(id))) return fail("That video no longer exists.");
    await recordAudit(admin, { action: "download_video.delete", target: id, summary: "Deleted a video" });
    refreshDownloads();
    return { ok: true };
  } catch (error) {
    console.error("[downloads] Could not delete help video", error);
    return fail("Something went wrong. Try again.");
  }
}
