import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { recordActivity } from "@/lib/db/activity";
import { getDataPruningSettings, pruneExpiredData } from "@/lib/db/data-pruning";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    return NextResponse.json({ error: "CRON_SECRET is missing or too short" }, { status: 503 });
  }
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const settings = await getDataPruningSettings();
    const enabled = Object.values(settings).some((rule) => rule.enabled);
    if (!enabled) {
      return NextResponse.json(
        { skipped: true, reason: "No pruning categories are enabled." },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const deleted = await pruneExpiredData(settings);
    const total = Object.values(deleted).reduce((sum, count) => sum + count, 0);
    await recordActivity({
      category: "system",
      event: "cron.data-pruning",
      summary: `Pruning run deleted ${total} records`,
      meta: deleted,
    });
    return NextResponse.json({ skipped: false, deleted, total }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cron] Data pruning failed", error);
    await recordActivity({
      category: "system",
      event: "cron.data-pruning.failed",
      summary: "Scheduled data pruning failed",
    });
    return NextResponse.json({ error: "Could not prune expired data" }, { status: 500 });
  }
}
