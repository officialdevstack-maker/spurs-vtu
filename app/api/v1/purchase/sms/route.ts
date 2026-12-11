import { authenticateApi } from "@/lib/api/auth";
import { apiError, readJson } from "@/lib/api/response";
import { purchaseOptions, purchaseResponse } from "@/lib/api/purchase-response";
import { runSmsPurchase } from "@/lib/purchase/sms";

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "purchase");
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body) return apiError("invalid_request", "Send a JSON body.", 400);
  const { message, recipients, reference } = body;
  if (
    typeof message !== "string" ||
    typeof reference !== "string" ||
    (typeof recipients !== "string" && !Array.isArray(recipients))
  ) {
    return apiError("invalid_request", "message, recipients and reference (a UUID) are required.", 400);
  }
  const { options, extra } = purchaseOptions(auth.ctx, body, request);
  try {
    const result = await runSmsPurchase(
      { sub: auth.ctx.customerId, name: auth.ctx.customerName },
      { message, recipients, reference, ...extra },
      options,
    );
    return purchaseResponse(reference, result, options.platform);
  } catch (error) {
    console.error("[api] SMS purchase", reference, error);
    return apiError("server_error", "Something went wrong. Check the order status before retrying.", 500);
  }
}
