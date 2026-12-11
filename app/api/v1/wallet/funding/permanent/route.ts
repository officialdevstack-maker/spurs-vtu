import { randomUUID } from "node:crypto";
import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import { accountDetails, getFlutterwave } from "@/lib/flutterwave";
import {
  deleteCreatingPaymentPointAccount,
  getFlutterwaveAccount,
  getPaymentPointAccount,
  reserveFlutterwaveAccount,
  reservePaymentPointAccount,
  saveFlutterwaveAccount,
  savePaymentPointAccount,
} from "@/lib/db/wallet";
import { getPool } from "@/lib/db";
import {
  getPaymentPointProviderSettings,
  getPaymentProviderSettings,
} from "@/lib/db/payment-providers";
import { getFundingBvn } from "@/lib/db/site-settings";
import {
  createPaymentPointAccount,
  PaymentPointApiError,
} from "@/lib/paymentpoint";

type FundingProvider = "flutterwave" | "paymentpoint";

function providerFromBody(body: unknown): FundingProvider | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const provider = (body as Record<string, unknown>).provider;
  if (provider === undefined) return "flutterwave";
  return provider === "flutterwave" || provider === "paymentpoint" ? provider : null;
}

function creatingConflict() {
  return apiError(
    "conflict",
    "Your account request is still in progress. Contact support before trying again.",
    409,
  );
}

export async function POST(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text.length > 32_000) {
      return apiError("invalid_request", "The request is too large.", 400);
    }
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return apiError("invalid_request", "Send a valid JSON request.", 400);
  }
  const provider = providerFromBody(body);
  if (!provider) {
    return apiError("invalid_request", "Choose a supported funding provider.", 400);
  }

  try {
    const { rows } = await getPool().query<{
      email: string | null;
      name: string | null;
      phone: string | null;
    }>(
      "select email, name, phone from customers where id = $1",
      [auth.ctx.customerId],
    );
    const customer = rows[0];
    const name = customer?.name?.trim() || auth.ctx.customerName?.trim() || "";

    if (provider === "flutterwave") {
      const existing = await getFlutterwaveAccount(auth.ctx.customerId);
      if (existing?.status === "active" && existing.accountNumber && existing.bankName) {
        return apiOk({
          accountNumber: existing.accountNumber,
          bankName: existing.bankName,
          accountName: existing.accountName ?? "",
        });
      }
      if (existing?.status === "creating") return creatingConflict();
      if (!customer?.email || !name) {
        return apiError("invalid_request", "Add your name and email before creating a permanent account.", 400);
      }

      const settings = await getPaymentProviderSettings();
      if (
        !settings?.enabled ||
        !settings.hasPublicKey ||
        !settings.hasSecretKey ||
        !settings.hasWebhookHash
      ) {
        return apiError("unavailable", "Permanent account creation is not configured. Please contact support.", 503);
      }
      const bvn = await getFundingBvn();
      if (!/^\d{11}$/.test(bvn)) {
        return apiError("unavailable", "Permanent account creation is not configured. Please contact support.", 503);
      }

      let flutterwave: Awaited<ReturnType<typeof getFlutterwave>>;
      try {
        flutterwave = await getFlutterwave();
      } catch (error) {
        console.error("[api] Flutterwave funding is unavailable", error instanceof Error ? error.name : "Unknown error");
        return apiError("unavailable", "Funding is not available right now. Please try again later.", 503);
      }

      const reservation = await reserveFlutterwaveAccount(
        auth.ctx.customerId,
        existing?.txRef ?? randomUUID(),
      );
      if (!reservation.created) {
        if (
          reservation.account.status === "active" &&
          reservation.account.accountNumber &&
          reservation.account.bankName
        ) {
          return apiOk({
            accountNumber: reservation.account.accountNumber,
            bankName: reservation.account.bankName,
            accountName: reservation.account.accountName ?? "",
          });
        }
        return creatingConflict();
      }

      try {
        const response = await flutterwave.VirtualAcct.create({
          email: customer.email,
          is_permanent: true,
          bvn,
          tx_ref: reservation.account.txRef,
          narration: name.slice(0, 100),
        });
        const details = accountDetails(response);
        const account = await saveFlutterwaveAccount({
          customerId: auth.ctx.customerId,
          txRef: reservation.account.txRef,
          accountNumber: details.accountNumber,
          bankName: details.bankName,
          accountName: details.accountName || name,
        });
        return apiOk({
          accountNumber: account.accountNumber,
          bankName: account.bankName,
          accountName: account.accountName ?? "",
        });
      } catch (error) {
        console.error("[api] Flutterwave permanent account setup failed", error instanceof Error ? error.name : "Unknown error");
        return apiError("server_error", "We couldn't create your permanent account. Contact support before trying again.", 500);
      }
    }

    const existing = await getPaymentPointAccount(auth.ctx.customerId);
    if (existing?.status === "active" && existing.accountNumber && existing.bankName) {
      return apiOk({
        accountNumber: existing.accountNumber,
        bankName: existing.bankName,
        accountName: existing.accountName ?? "",
      });
    }
    if (existing?.status === "creating") return creatingConflict();
    if (!customer?.email || !name) {
      return apiError("invalid_request", "Add your name and email before creating a funding account.", 400);
    }
    const phoneNumber = customer.phone?.trim();
    if (!phoneNumber) {
      return apiError("invalid_request", "Add a phone number before creating a funding account.", 400);
    }

    const settings = await getPaymentPointProviderSettings();
    if (
      !settings?.enabled ||
      !settings.hasApiKey ||
      !settings.hasApiSecret ||
      !settings.hasBusinessId ||
      !settings.hasWebhookSecret
    ) {
      return apiError("unavailable", "Permanent account creation is not configured. Please contact support.", 503);
    }
    const bvn = await getFundingBvn();
    if (!/^\d{11}$/.test(bvn)) {
      return apiError("unavailable", "Permanent account creation is not configured. Please contact support.", 503);
    }

    const reservation = await reservePaymentPointAccount(auth.ctx.customerId);
    if (!reservation.created) {
      if (
        reservation.account.status === "active" &&
        reservation.account.accountNumber &&
        reservation.account.bankName
      ) {
        return apiOk({
          accountNumber: reservation.account.accountNumber,
          bankName: reservation.account.bankName,
          accountName: reservation.account.accountName ?? "",
        });
      }
      return creatingConflict();
    }

    let details: Awaited<ReturnType<typeof createPaymentPointAccount>>;
    try {
      details = await createPaymentPointAccount({
        email: customer.email,
        name: name.slice(0, 100),
        phoneNumber,
        bvn,
      });
    } catch (error) {
      const requestRejected =
        error instanceof PaymentPointApiError && error.status >= 400 && error.status < 500;
      const accountMayExist = !(error instanceof PaymentPointApiError) || error.accountMayExist;
      if (!accountMayExist) await deleteCreatingPaymentPointAccount(auth.ctx.customerId);
      console.error("[api] PaymentPoint permanent account setup failed", {
        status: error instanceof PaymentPointApiError ? error.status : null,
        error: error instanceof Error ? error.name : "Unknown error",
      });
      return requestRejected
        ? apiError("invalid_request", "Your details were not accepted. Check your profile details and try again.", 400)
        : apiError(
            "server_error",
            accountMayExist
              ? "PaymentPoint may have created your account. Contact support before trying again."
              : "Funding is not available right now. Please try again later.",
            502,
          );
    }

    try {
      const account = await savePaymentPointAccount({
        customerId: auth.ctx.customerId,
        accountNumber: details.accountNumber,
        bankName: details.bankName,
        accountName: details.accountName || name,
        reservedAccountId: details.reservedAccountId,
      });
      return apiOk({
        accountNumber: account.accountNumber,
        bankName: account.bankName,
        accountName: account.accountName ?? "",
      });
    } catch (error) {
      console.error("[api] PaymentPoint account was created but could not be saved", error instanceof Error ? error.name : "Unknown error");
      return apiError("server_error", "Your account was created, but we couldn't save its details. Contact support.", 500);
    }
  } catch (error) {
    console.error("[api] permanent funding", error instanceof Error ? error.name : "Unknown error");
    return apiError("server_error", "We couldn't create your permanent account. Please try again.", 500);
  }
}
