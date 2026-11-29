import { spurs } from "@/lib/spurs";

export async function GET(request: Request) {
  const url = new URL(spurs.signOutUrl(), request.url);
  url.search = new URL(request.url).search;
  return spurs.GET(new Request(url, { headers: request.headers }));
}
