import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import { getSmsSettings, pickSmsProvider } from "@/lib/db/sms";

export async function GET(request: Request) {
  const auth = await authenticateApi(request, "catalog");
  if (!auth.ok) return auth.response;
  try {
    const [settings, providerId] = await Promise.all([getSmsSettings(), pickSmsProvider(null)]);
    return apiOk({
      enabled: settings.enabled && !!providerId,
      unitPrice: settings.unitPrice,
      maxRecipients: settings.maxRecipients,
    });
  } catch (error) {
    console.error("[api] SMS catalog", error);
    return apiError("server_error", "Something went wrong. Try again.", 500);
  }
}
