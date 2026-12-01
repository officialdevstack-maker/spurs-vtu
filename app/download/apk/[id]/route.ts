import { NextResponse } from "next/server";
import { countDownload, getActiveReleaseFile } from "@/lib/db/downloads";
import { presignApkDownload } from "@/lib/storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });

  try {
    const release = await getActiveReleaseFile(id);
    if (!release) return new NextResponse("Not found", { status: 404 });

    const filename = `spur-vtu-${release.version.replace(/[^\w.-]/g, "")}.apk`;
    const url = await presignApkDownload(release.key, filename);
    await countDownload(id);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[download] Could not prepare APK download", error);
    return new NextResponse("Download unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
