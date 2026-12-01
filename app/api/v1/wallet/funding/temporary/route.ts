import { authenticateApi } from "@/lib/api/auth";
import { apiError } from "@/lib/api/response";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;
  return apiError("gone", "Temporary funding accounts are no longer supported.", 410);
}
