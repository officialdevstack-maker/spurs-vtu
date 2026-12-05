import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { processBroadcast } from "@/lib/broadcast";
import { activateDueBroadcasts, listSendingBroadcastIds } from "@/lib/db/announcements";
import { recordActivity } from "@/lib/db/activity";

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
    const scheduledIds = await activateDueBroadcasts();
    const sendingIds = await listSendingBroadcastIds();
    const ids = [...new Set([...scheduledIds, ...sendingIds])];
    for (const id of ids) await processBroadcast(id, 20_000);
    await recordActivity({
      category: "system",
      event: "cron.broadcasts",
      summary: "Processed scheduled broadcasts",
      meta: { checked: ids.length },
    });
    return NextResponse.json({ checked: ids.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cron] Could not process broadcasts", error);
    await recordActivity({ category: "system", event: "cron.broadcasts.failed", summary: "Broadcast processing failed" });
    return NextResponse.json({ error: "Could not process broadcasts" }, { status: 500 });
  }
}
