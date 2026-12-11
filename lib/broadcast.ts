import "server-only";
import { renderTemplate, type BroadcastResults, type Channel } from "@/lib/admin/announcements";
import {
  claimBroadcast,
  finishBroadcast,
  insertSystemNotifications,
  nextAudienceChunk,
  saveProgress,
} from "@/lib/db/announcements";
import { deliver, deliverSmsBatch } from "@/lib/messaging/send";
import { normalizePhone, PHONE_PATTERN } from "@/lib/phone";
import { chunk as chunkItems } from "@/lib/sms-purchase";

const CHUNK = 50;
const CONCURRENCY = 10;

function tally(results: BroadcastResults, channel: Channel, key: "sent" | "failed" | "pending" | "skipped", n = 1) {
  const row = (results[channel] ??= { sent: 0, failed: 0, pending: 0, skipped: 0 });
  row.pending ??= 0;
  row[key] = (row[key] ?? 0) + n;
}

async function runPool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

export async function processBroadcast(id: string, budgetMs = 25_000): Promise<void> {
  const job = await claimBroadcast(id);
  if (!job) return;

  const started = Date.now();
  let cursor = job.cursor;
  let processed = job.processed;
  const results = job.results;

  try {
    while (true) {
      if (Date.now() - started > budgetMs) {
        await saveProgress(id, { cursor, processed, results }, true);
        return;
      }

      const chunk = await nextAudienceChunk(job.audience, job.packageId, cursor, CHUNK);
      if (chunk.length === 0) break;

      if (job.channels.includes("system")) {
        const inserted = await insertSystemNotifications(id, chunk.map((r) => ({
          customerId: r.id,
          title: renderTemplate(job.title, r),
          body: renderTemplate(job.body, r),
        })));
        tally(results, "system", "sent", inserted);
      }

      for (const channel of ["email", "sms", "push"] as const) {
        if (!job.channels.includes(channel)) continue;
        if (channel === "sms") {
          const groups = new Map<string, string[]>();
          for (const recipient of chunk) {
            if (!recipient.notifyPromotions || !recipient.notifySms) {
              tally(results, channel, "skipped");
              continue;
            }
            const phone = normalizePhone(recipient.phone ?? "");
            if (!PHONE_PATTERN.test(phone)) {
              tally(results, channel, "skipped");
              continue;
            }
            const message = renderTemplate(job.body, recipient);
            const group = groups.get(message) ?? [];
            group.push(phone);
            groups.set(message, group);
          }

          let batchIndex = 0;
          for (const [message, numbers] of groups) {
            for (const numberChunk of chunkItems(numbers)) {
              const counts = await deliverSmsBatch(
                numberChunk,
                message,
                `bc-${id}-${processed}-${batchIndex++}`,
              );
              tally(results, channel, "sent", counts.sent);
              tally(results, channel, "failed", counts.failed);
              tally(results, channel, "pending", counts.pending);
            }
          }
          continue;
        }
        await runPool(chunk, CONCURRENCY, async (r) => {
          const optedIn = channel === "email" ? r.notifyEmail : r.notifyPush;
          if (!r.notifyPromotions || !optedIn) {
            tally(results, channel, "skipped");
            return;
          }
          tally(results, channel, await deliver(channel, r, renderTemplate(job.title, r), renderTemplate(job.body, r)));
        });
      }

      cursor = chunk[chunk.length - 1].id;
      processed += chunk.length;
      await saveProgress(id, { cursor, processed, results });
    }
    await finishBroadcast(id, "sent");
  } catch (error) {
    console.error("[broadcast] Failed", id, error);
    await finishBroadcast(id, "failed").catch(() => undefined);
  }
}

