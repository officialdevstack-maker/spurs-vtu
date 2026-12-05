import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { deliverDue } from "@/lib/api/webhooks";
import { recordActivity } from "@/lib/db/activity";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return NextResponse.json({ error: "CRON_SECRET is missing or too short" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const report = await deliverDue(25_000);
    await recordActivity({
      category: "system",
      event: "cron.webhooks",
      summary: "Processed outbound webhook deliveries",
      meta: report,
    });
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cron] Webhook delivery failed", error);
    await recordActivity({ category: "system", event: "cron.webhooks.failed", summary: "Outbound webhook processing failed" });
    return NextResponse.json({ error: "Could not deliver webhooks" }, { status: 500 });
  }
}
