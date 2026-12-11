import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import { getSmsCatalog } from "@/lib/db/sms";

export async function GET(request: Request) {
  const auth = await authenticateApi(request, "catalog");
  if (!auth.ok) return auth.response;
  try {
    const catalog = await getSmsCatalog();
    if (!catalog) return apiError("unavailable", "Bulk SMS isn't available right now.", 503);
    return apiOk(catalog);
  } catch (error) {
    console.error("[api] SMS catalog", error);
    return apiError("server_error", "Something went wrong. Try again.", 500);
  }
}
