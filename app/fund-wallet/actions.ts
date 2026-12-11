"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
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
import { normalizePhone, PHONE_PATTERN } from "@/lib/phone";
import {
  createPaymentPointAccount,
  PaymentPointApiError,
} from "@/lib/paymentpoint";
import { getFundingBvn } from "@/lib/db/site-settings";
import {
  getPaymentPointProviderSettings,
  getPaymentProviderSettings,
} from "@/lib/db/payment-providers";
import { requireSpursUser } from "@/lib/spurs";
import {
  activateFundingPromo as activatePromo,
  clearCustomerFundingPromo,
  getCustomerFundingPromo,
} from "@/lib/db/funding-promotions";
import type { CustomerFundingPromo } from "@/lib/admin/funding-promotions";

export type FundingActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

export type FundingAccountResult = {
  accountNumber: string;
  bankName: string;
  accountName: string;
};

export async function activateFundingCode(code: string): Promise<FundingActionResult<CustomerFundingPromo | null>> {
  const user = await requireSpursUser();
  if (typeof code !== "string" || code.trim().length < 4 || code.trim().length > 20) {
    return { ok: false, error: "Enter a valid funding promotion code." };
  }
  try {
    const result = await activatePromo(user.sub, code.trim().toUpperCase());
    if (result === "invalid") return { ok: false, error: "That funding promotion code was not found." };
    if (result === "inactive") return { ok: false, error: "That funding promotion is not active." };
    if (result === "limit_reached") return { ok: false, error: "That funding promotion has reached its limit." };
    const promo = await getCustomerFundingPromo(user.sub);
    revalidatePath("/fund-wallet");
    return { ok: true, value: promo };
  } catch (error) {
    console.error("[funding] Could not activate funding promotion", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, error: "We couldn't apply that code. Please try again." };
  }
}

export async function removeFundingCode(): Promise<FundingActionResult<null>> {
  const user = await requireSpursUser();
  try {
    await clearCustomerFundingPromo(user.sub);
    revalidatePath("/fund-wallet");
    return { ok: true, value: null };
  } catch (error) {
    console.error("[funding] Could not remove funding promotion", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, error: "We couldn't remove that code. Please try again." };
  }
}

function customerName(user: { name?: string | null; username?: string | null }) {
  const name = user.name?.trim() || user.username?.trim() || "Spurs customer";
  return name.slice(0, 100);
}

function logPaymentPointError(context: string, error: unknown): void {
  if (error instanceof PaymentPointApiError) {
    console.error(context, { status: error.status, providerMessage: error.providerMessage });
  } else {
    console.error(
      context,
      error instanceof Error ? { name: error.name, message: error.message } : "Unknown error",
    );
  }
}

function publicAccount(account: {
  accountNumber: string | null;
  bankName: string | null;
  accountName: string | null;
}): FundingActionResult<FundingAccountResult> {
  if (!account.accountNumber || !account.bankName) {
    return { ok: false, error: "We couldn't retrieve usable account details. Please try again." };
  }
  return {
    ok: true,
    value: {
      accountNumber: account.accountNumber,
      bankName: account.bankName,
      accountName: account.accountName ?? "",
    },
  };
}

export async function createPermanentFundingAccount(): Promise<FundingActionResult<FundingAccountResult>> {
  const user = await requireSpursUser();
  if (!user.email || (!user.name && !user.username)) {
    return { ok: false, error: "Add your name and email to your Spurs account before creating a permanent account." };
  }

  const existing = await getFlutterwaveAccount(user.sub);
  if (existing?.status === "active") return publicAccount(existing);
  const bvn = await getFundingBvn();
  if (!/^\d{11}$/.test(bvn)) {
    return { ok: false, error: "Permanent account creation is not configured. Please contact support." };
  }

  let flutterwave: Awaited<ReturnType<typeof getFlutterwave>>;
  try {
    flutterwave = await getFlutterwave();
  } catch (error) {
    console.error("[funding] Payment provider is not configured", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, error: "Funding is not available right now." };
  }

  try {
    const txRef = existing?.txRef ?? randomUUID();
    const reservation = await reserveFlutterwaveAccount(user.sub, txRef);
    if (!reservation.created) {
      if (reservation.account.status === "active") return publicAccount(reservation.account);
      return { ok: false, error: "Bank account setup is already in progress. Please check back later." };
    }
    const reserved = reservation.account;
    const name = customerName(user);
    const response = await flutterwave.VirtualAcct.create({
      email: user.email,
      is_permanent: true,
      bvn,
      tx_ref: reserved.txRef,
      narration: name,
    });
    const details = accountDetails(response);
    const account = await saveFlutterwaveAccount({
      customerId: user.sub,
      txRef: reserved.txRef,
      accountNumber: details.accountNumber,
      bankName: details.bankName,
      accountName: details.accountName || name,
    });
    revalidatePath("/fund-wallet");
    revalidatePath("/dashboard");
    return publicAccount(account);
  } catch (error) {
    console.error("[funding] Permanent account setup failed", error instanceof Error ? error.name : "Unknown error");
    return {
      ok: false,
      error: "We couldn't create your permanent account. Check your details and try again.",
    };
  }
}

export async function createPaymentPointFundingAccount(): Promise<FundingActionResult<FundingAccountResult>> {
  const user = await requireSpursUser();
  if (!user.email || (!user.name && !user.username)) {
    return { ok: false, error: "Add your name and email to your Spurs account before creating an account." };
  }
  const { rows } = await getPool().query<{ phone: string | null }>(
    "select phone from customers where id = $1",
    [user.sub],
  );
  const phoneNumber = rows[0]?.phone?.trim();
  if (!phoneNumber) {
    return { ok: false, error: "Add a phone number to your Spurs account before creating a funding account." };
  }
  const normalizedPhone = normalizePhone(phoneNumber);
  if (!PHONE_PATTERN.test(normalizedPhone)) {
    return {
      ok: false,
      error: "Update your profile with a valid 11-digit Nigerian phone number before creating a funding account.",
    };
  }
  const bvn = await getFundingBvn();
  if (!/^\d{11}$/.test(bvn)) {
    return { ok: false, error: "Permanent account creation is not configured. Please contact support." };
  }

  const reservation = await reservePaymentPointAccount(user.sub);
  if (!reservation.created) {
    if (
      reservation.account.status === "active" &&
      reservation.account.accountNumber &&
      reservation.account.bankName
    ) {
      return publicAccount(reservation.account);
    }
    return { ok: false, error: "Bank account setup is already in progress. Please check back later." };
  }

  const name = customerName(user);
  let details: Awaited<ReturnType<typeof createPaymentPointAccount>>;
  try {
    details = await createPaymentPointAccount({ email: user.email, name, phoneNumber: normalizedPhone, bvn });
  } catch (error) {
    const requestRejected =
      error instanceof PaymentPointApiError && error.status >= 400 && error.status < 500;
    const accountMayExist = !(error instanceof PaymentPointApiError) || error.accountMayExist;
    if (!accountMayExist) await deleteCreatingPaymentPointAccount(user.sub);
    logPaymentPointError("[funding] PaymentPoint account setup failed", error);
    return {
      ok: false,
      error: requestRejected
        ? "Your details were not accepted. Check your profile details and try again."
        : accountMayExist
          ? "PaymentPoint may have created your account. Contact support before trying again."
          : "PaymentPoint account creation could not be started. Please contact support.",
    };
  }

  try {
    const account = await savePaymentPointAccount({
      customerId: user.sub,
      accountNumber: details.accountNumber,
      bankName: details.bankName,
      accountName: details.accountName || name,
      reservedAccountId: details.reservedAccountId,
    });
    revalidatePath("/fund-wallet");
    revalidatePath("/dashboard");
    return publicAccount(account);
  } catch (error) {
    console.error("[funding] PaymentPoint account was created but could not be saved", error instanceof Error ? error.name : "Unknown error");
    return {
      ok: false,
      error: "Your account was created, but we couldn't save its details. Contact support before trying again.",
    };
  }
}

export async function createFundingAccountsAfterAuth(): Promise<{ failed: boolean }> {
  const user = await requireSpursUser();
  const [
    flutterwaveSettings,
    paymentPointSettings,
    flutterwaveAccount,
    paymentPointAccount,
    bvn,
  ] = await Promise.all([
    getPaymentProviderSettings(),
    getPaymentPointProviderSettings(),
    getFlutterwaveAccount(user.sub),
    getPaymentPointAccount(user.sub),
    getFundingBvn(),
  ]);
  const attempts: Array<() => Promise<FundingActionResult<FundingAccountResult>>> = [];

  if (flutterwaveSettings?.enabled && !flutterwaveAccount) {
    attempts.push(createPermanentFundingAccount);
  }
  if (paymentPointSettings?.enabled && !paymentPointAccount) {
    attempts.push(createPaymentPointFundingAccount);
  }

  if (attempts.length === 0) {
    const unresolved =
      (flutterwaveSettings?.enabled &&
        Boolean(
          flutterwaveAccount &&
            (flutterwaveAccount.status !== "active" ||
              !flutterwaveAccount.accountNumber ||
              !flutterwaveAccount.bankName),
        )) ||
      (paymentPointSettings?.enabled &&
        Boolean(
          paymentPointAccount &&
            (paymentPointAccount.status !== "active" ||
              !paymentPointAccount.accountNumber ||
              !paymentPointAccount.bankName),
        ));
    return { failed: Boolean(unresolved) };
  }
  if (!/^\d{11}$/.test(bvn)) return { failed: true };

  const results = await Promise.allSettled(attempts.map((attempt) => attempt()));
  const failed = results.some(
    (result) => result.status === "rejected" || !result.value.ok,
  );
  if (failed) {
    console.error("[funding] Automatic bank account setup was incomplete", {
      failedCount: results.filter(
        (result) => result.status === "rejected" || (result.status === "fulfilled" && !result.value.ok),
      ).length,
    });
  }
  return { failed };
}
