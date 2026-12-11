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
import { getFundingBvn } from "@/lib/db/site-settings";

type FundingProvider = "flutterwave" | "paymentpoint";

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
      fundingBvn,
    ] = await Promise.all([
      getFlutterwaveAccount(auth.ctx.customerId),
      getPaymentPointAccount(auth.ctx.customerId),
      getRecentFundingIntents(auth.ctx.customerId, 10),
      getRecentPaymentPointFundingIntents(auth.ctx.customerId, 10),
      getPaymentProviderSettings(),
      getPaymentPointProviderSettings(),
      getFundingBvn(),
    ]);
    const fundingBvnConfigured = /^\d{11}$/.test(fundingBvn);
    const availableProviders: FundingProvider[] = [];
    if (
      fundingBvnConfigured &&
      flutterwaveSettings?.enabled &&
      flutterwaveSettings.hasPublicKey &&
      flutterwaveSettings.hasSecretKey &&
      flutterwaveSettings.hasWebhookHash
    ) {
      availableProviders.push("flutterwave");
    }
    if (
      fundingBvnConfigured &&
      paymentPointSettings?.enabled &&
      paymentPointSettings.hasApiKey &&
      paymentPointSettings.hasApiSecret &&
      paymentPointSettings.hasBusinessId &&
      paymentPointSettings.hasWebhookSecret
    ) {
      availableProviders.push("paymentpoint");
    }
    const accounts = [
      ...(permanent?.status === "active" && permanent.accountNumber && permanent.bankName
        ? [{
            provider: "flutterwave" as const,
            accountNumber: permanent.accountNumber,
            bankName: permanent.bankName,
            accountName: permanent.accountName ?? "",
          }]
        : []),
      ...(paymentPoint?.status === "active" && paymentPoint.accountNumber && paymentPoint.bankName
        ? [{
            provider: "paymentpoint" as const,
            accountNumber: paymentPoint.accountNumber,
            bankName: paymentPoint.bankName,
            accountName: paymentPoint.accountName ?? "",
          }]
        : []),
    ].filter((account, index, all) =>
      all.findIndex(
        (candidate) => candidate.bankName.trim().toLowerCase() === account.bankName.trim().toLowerCase(),
      ) === index,
    );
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
      accounts,
      pending: [...paymentPointPending, ...flutterwavePending],
    });
  } catch (error) {
    console.error("[api] wallet funding", error);
    return apiError("server_error", "Something went wrong.", 500);
  }
}
