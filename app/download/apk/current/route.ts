import { connection, NextResponse } from "next/server";
import { countDownload, getLatestActiveReleaseFile } from "@/lib/db/downloads";
import { presignApkDownload } from "@/lib/storage";

function isLikelyBrowserRequest(request: Request): boolean {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent) return false;
  if (/bot|crawler|spider|preview|health|curl|wget|undici|node/i.test(userAgent)) return false;
  return true;
}

export async function GET(request: Request) {
  await connection();
  try {
    const release = await getLatestActiveReleaseFile();
    if (!release) return new NextResponse("Not found", { status: 404 });

    const filename = `spur-vtu-${release.version.replace(/[^\w.-]/g, "")}.apk`;
    const url = await presignApkDownload(release.key, filename);
    if (isLikelyBrowserRequest(request)) await countDownload(release.id);

    return NextResponse.redirect(url, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[download] Could not prepare current APK download", error);
    return new NextResponse("Download unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
