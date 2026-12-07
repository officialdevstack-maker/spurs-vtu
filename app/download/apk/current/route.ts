import { NextResponse } from "next/server";
import { connection } from "next/server";
import { countPublicApkDownload } from "@/lib/db/downloads";

function isLikelyBrowserRequest(request: Request): boolean {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent) return false;
  if (/bot|crawler|spider|preview|health|curl|wget|undici|node/i.test(userAgent)) return false;
  return true;
}

export async function GET(request: Request) {
  await connection();
  try {
    if (isLikelyBrowserRequest(request)) {
      await countPublicApkDownload();
    }
    return NextResponse.redirect(new URL("/downloads/spur-vtu.apk", request.url), {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[download] Could not count public APK download", error);
    return new NextResponse("Download unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
