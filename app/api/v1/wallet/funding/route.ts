import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getFlutterwaveAccount,
  getPaymentPointAccount,
  getRecentFundingIntents,
  getRecentPaymentPointFundingIntents,
} from "@/lib/db/wallet";
import {
  getPaymentPointProviderSettings,
  getPaymentProviderSettings,
} from "@/lib/db/payment-providers";
import { getSiteSettings } from "@/lib/db/site-settings";

export async function GET(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;
  try {
    const [
      permanent,
      paymentPoint,
      flutterwavePending,
      paymentPointPending,
      flutterwaveSettings,
      paymentPointSettings,
      siteSettings,
    ] = await Promise.all([
      getFlutterwaveAccount(auth.ctx.customerId),
      getPaymentPointAccount(auth.ctx.customerId),
      getRecentFundingIntents(auth.ctx.customerId, 10),
      getRecentPaymentPointFundingIntents(auth.ctx.customerId, 10),
      getPaymentProviderSettings(),
      getPaymentPointProviderSettings(),
      getSiteSettings(),
    ]);
    const availableProviders = [];
    if (
      siteSettings.fundingBvnConfigured &&
      flutterwaveSettings?.enabled &&
      flutterwaveSettings.hasPublicKey &&
      flutterwaveSettings.hasSecretKey &&
      flutterwaveSettings.hasWebhookHash
    ) {
      availableProviders.push("flutterwave");
    }
    if (
      siteSettings.fundingBvnConfigured &&
      paymentPointSettings?.enabled &&
      paymentPointSettings.hasApiKey &&
      paymentPointSettings.hasApiSecret &&
      paymentPointSettings.hasBusinessId &&
      paymentPointSettings.hasWebhookSecret
    ) {
      availableProviders.push("paymentpoint");
    }
    return apiOk({
      permanent: permanent?.status === "active"
        ? { accountNumber: permanent.accountNumber, bankName: permanent.bankName, accountName: permanent.accountName }
        : null,
      permanentStatus: permanent?.status ?? null,
      paymentPoint: paymentPoint?.status === "active"
        ? { accountNumber: paymentPoint.accountNumber, bankName: paymentPoint.bankName, accountName: paymentPoint.accountName }
        : null,
      paymentPointStatus: paymentPoint?.status ?? null,
      availableProviders,
      pending: [...paymentPointPending, ...flutterwavePending],
    });
  } catch (error) {
    console.error("[api] wallet funding", error);
    return apiError("server_error", "Something went wrong.", 500);
  }
}
