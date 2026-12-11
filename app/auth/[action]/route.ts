import { NextResponse, type NextRequest } from "next/server";
import { spurs } from "@/lib/spurs";

function failure(request: NextRequest, reason: string, response?: Response): NextResponse {
  const origin = process.env.APP_URL?.trim() || request.nextUrl.origin;
  const url = new URL("/auth/error", origin);
  url.searchParams.set("reason", reason);

  const headers = new Headers();
  const setCookie = response?.headers.get("set-cookie");
  if (setCookie) headers.set("set-cookie", setCookie);
  return NextResponse.redirect(url, { headers });
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const response = await spurs.GET(request);
    if (request.nextUrl.searchParams.has("error")) {
      return failure(
        request,
        request.nextUrl.searchParams.get("error") === "access_denied" ? "denied" : "provider",
        response,
      );
    }
    if (response.status >= 400) return failure(request, "exchange", response);

    if (request.nextUrl.pathname === "/auth/callback" && response.status === 302) {
      const location = response.headers.get("location");
      if (location) {
        const appUrl =
          process.env.APP_URL?.trim() ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : request.nextUrl.origin);
        const appOrigin = new URL(appUrl).origin;
        const destination = new URL(location, appOrigin);
        if (destination.origin === appOrigin) {
          const completion = new URL("/post-auth/complete", appOrigin);
          completion.searchParams.set(
            "returnTo",
            `${destination.pathname}${destination.search}${destination.hash}`,
          );
          response.headers.set("location", completion.toString());
        }
      }
    }

    return response;
  } catch (error) {
    console.error("[auth] Callback failed", error instanceof Error ? error.name : "Unknown error");
    return failure(request, "exchange");
  }
}
