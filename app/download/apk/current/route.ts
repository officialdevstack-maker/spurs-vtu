import { NextResponse } from "next/server";
import { countPublicApkDownload } from "@/lib/db/downloads";

export async function GET(request: Request) {
  try {
    await countPublicApkDownload();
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
