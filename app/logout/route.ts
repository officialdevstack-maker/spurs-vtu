// app/logout/route.ts
import { spurs } from "@/lib/spurs";

export async function GET(request: Request) {
  // Only a real page visit may end the session; prefetches and background fetches must not.
  const mode = request.headers.get("sec-fetch-mode");
  const purpose = request.headers.get("sec-purpose");
  if ((mode && mode !== "navigate") || purpose?.includes("prefetch")) {
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  const url = new URL(spurs.signOutUrl(), request.url);
  url.search = new URL(request.url).search;
  return spurs.GET(new Request(url, { headers: request.headers }));
}
