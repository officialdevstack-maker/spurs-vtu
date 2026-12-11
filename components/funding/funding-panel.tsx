"use client";

import { useState, useTransition } from "react";
import {
  activateFundingCode,
  createPaymentPointFundingAccount,
  createPermanentFundingAccount,
  removeFundingCode,
  type FundingAccountResult,
} from "@/app/fund-wallet/actions";
import { CopyButton } from "@/components/dashboard/copy-button";
import type { CustomerFundingPromo } from "@/lib/admin/funding-promotions";
import type { PaymentPointAccount } from "@/lib/db/wallet";
import { formatNaira } from "@/lib/format";

const primaryBtn =
  "h-11 rounded-xl bg-[#F2B632] px-5 text-sm font-semibold text-[#12343B] outline-none hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:cursor-not-allowed disabled:opacity-50";
const cardClass = "rounded-2xl border border-gray-200 p-5 dark:border-white/10 sm:p-6";
const mutedText = "text-gray-600 dark:text-[#9FB3B7]";

type PermanentAccountView = {
  accountNumber: string | null;
  bankName: string | null;
  accountName: string | null;
  status: "creating" | "active";
};

function AccountDetails({ account }: { account: FundingAccountResult }) {
  return (
    <div className="mt-4 rounded-xl bg-[#E6F4EC] p-4 text-sm dark:bg-[#4CC38A]/10">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className={mutedText}>Bank</dt>
          <dd className="mt-1 font-semibold">{account.bankName}</dd>
        </div>
        <div>
          <dt className={mutedText}>Account number</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{account.accountNumber}</dd>
        </div>
        <div>
          <dt className={mutedText}>Account name</dt>
          <dd className="mt-1 font-semibold">{account.accountName || "Your name"}</dd>
        </div>
      </dl>
      <div className="mt-4">
        <CopyButton value={account.accountNumber} label="Copy account number" />
      </div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className={`mt-4 text-sm ${mutedText}`}>
      {children}
    </p>
  );
}

function SectionHeading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h2 className="font-semibold">{title}</h2>
      <p className={`mt-1 text-sm ${mutedText}`}>{children}</p>
    </>
  );
}

function FundingPromoCode({ activePromo }: { activePromo: CustomerFundingPromo | null }) {
  const [promo, setPromo] = useState(activePromo);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function activate() {
    setError("");
    startTransition(async () => {
      try {
        const result = await activateFundingCode(code);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPromo(result.value);
        setCode("");
      } catch {
        setError("We couldn't apply that code. Please try again.");
      }
    });
  }

  function remove() {
    setError("");
    startTransition(async () => {
      try {
        const result = await removeFundingCode();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPromo(null);
      } catch {
        setError("We couldn't remove that code. Please try again.");
      }
    });
  }

  return (
    <section className={cardClass}>
      <SectionHeading title="Funding promo code">
        Apply a code to your next qualifying confirmed deposit.
      </SectionHeading>
      {promo ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl bg-[#E6F4EC] p-4 dark:bg-[#4CC38A]/10 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-semibold">{promo.name}</p>
            <p className="mt-1 break-all text-sm">
              Code <span className="font-bold tracking-wide">{promo.code}</span>
              {" · "}
              {promo.rewardType === "percent" ? `${promo.rewardValue}% of net credited` : formatNaira(promo.rewardValue)}
              {" · "}
              minimum net deposit {formatNaira(promo.minDeposit)}
            </p>
          </div>
          <button type="button" onClick={remove} disabled={pending} className={primaryBtn}>
            {pending ? "Please wait…" : "Remove code"}
          </button>
        </div>
      ) : (
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            activate();
          }}
        >
          <input
            aria-label="Funding promotion code"
            autoComplete="off"
            maxLength={20}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder="Enter code"
            className={`h-11 min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]`}
          />
          <button type="submit" disabled={pending || code.length < 4} className={primaryBtn}>
            {pending ? "Applying…" : "Apply code"}
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[#C8432B]">{error}</p>}
    </section>
  );
}

export function FundingPanel({
  balance,
  permanentAccount,
  fundingBvnConfigured,
  flutterwaveEnabled,
  paymentPointAccount,
  paymentPointEnabled,
  activeFundingPromo,
}: {
  balance: number | null;
  permanentAccount: PermanentAccountView | null;
  fundingBvnConfigured: boolean;
  flutterwaveEnabled: boolean;
  paymentPointAccount: PaymentPointAccount | null;
  paymentPointEnabled: boolean;
  activeFundingPromo: CustomerFundingPromo | null;
}) {
  const [permanentAccountResult, setPermanentAccountResult] = useState<FundingAccountResult | null>(null);
  const [paymentPointAccountResult, setPaymentPointAccountResult] = useState<FundingAccountResult | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function createPermanent() {
    setError("");
    setPermanentAccountResult(null);
    startTransition(async () => {
      try {
        const result = await createPermanentFundingAccount();
        if (result.ok) {
          setPermanentAccountResult(result.value);
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't create your account. Please try again.");
      }
    });
  }

  function createPaymentPoint() {
    setError("");
    setPaymentPointAccountResult(null);
    startTransition(async () => {
      try {
        const result = await createPaymentPointFundingAccount();
        if (result.ok) {
          setPaymentPointAccountResult(result.value);
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't create your account. Please try again.");
      }
    });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-2xl bg-[#12343B] p-6 text-[#EEF3F4]">
        <p className="text-sm text-[#B9C8CB]">VTU wallet balance</p>
        <p className="mt-2 font-[family-name:var(--font-display)] text-4xl font-bold tabular-nums">
          {balance === null ? "Unavailable" : formatNaira(balance)}
        </p>
        <p className="mt-2 text-sm text-[#B9C8CB]">Deposits are credited to your VTU wallet after your payment is confirmed.</p>
      </section>

      <FundingPromoCode activePromo={activeFundingPromo} />

      <div className="space-y-6">
            {(paymentPointEnabled || paymentPointAccount) && (
              <section className={cardClass}>
                <SectionHeading title="Repeat-transfer account">
                  Use this account for repeat bank transfers. Payments are added to your VTU wallet after they are confirmed.
                </SectionHeading>
                {paymentPointAccount?.status === "active" && paymentPointAccount.accountNumber ? (
                  <AccountDetails
                    account={{
                      accountNumber: paymentPointAccount.accountNumber,
                      bankName: paymentPointAccount.bankName ?? "Bank",
                      accountName: paymentPointAccount.accountName ?? "",
                    }}
                  />
                ) : paymentPointAccount?.status === "creating" ? (
                  <>
                    <Notice>
                      Account setup is incomplete. Retry safely; if the provider already created your account, it will be returned.
                    </Notice>
                    <button type="button" onClick={createPaymentPoint} disabled={pending} className={`mt-4 ${primaryBtn}`}>
                      {pending ? "Checking account…" : "Retry account setup"}
                    </button>
                  </>
                ) : paymentPointEnabled && fundingBvnConfigured ? (
                  <button type="button" onClick={createPaymentPoint} disabled={pending} className={`mt-4 ${primaryBtn}`}>
                    {pending ? "Creating account…" : "Create repeat-transfer account"}
                  </button>
                ) : paymentPointEnabled ? (
                  <Notice>Permanent account setup is not configured. Please contact support.</Notice>
                ) : (
                  <Notice>New account creation is temporarily unavailable. Your existing account remains active for payments.</Notice>
                )}
                {paymentPointAccountResult &&
                  !(
                    paymentPointAccount?.status === "active" &&
                    paymentPointAccount.accountNumber === paymentPointAccountResult.accountNumber
                  ) && <AccountDetails account={paymentPointAccountResult} />}
                {!paymentPointEnabled && paymentPointAccount?.status === "active" && (
                  <p role="status" className={`mt-3 text-xs ${mutedText}`}>
                    New account creation is temporarily unavailable. Your existing account remains active for payments.
                  </p>
                )}
              </section>
            )}

            {(flutterwaveEnabled || permanentAccount) && (
              <section className={cardClass}>
                <SectionHeading title="Permanent account">
                  Use this account number for future bank transfers. Account verification is handled using the funding
                  details configured by the site administrator.
                </SectionHeading>
                {permanentAccount?.status === "active" && permanentAccount.accountNumber ? (
                  <AccountDetails
                    account={{
                      accountNumber: permanentAccount.accountNumber,
                      bankName: permanentAccount.bankName ?? "Bank",
                      accountName: permanentAccount.accountName ?? "",
                    }}
                  />
                ) : permanentAccount?.status === "creating" ? (
                  <>
                    <Notice>
                      Account setup is incomplete. Retry safely; if the provider already created your account, it will be returned.
                    </Notice>
                    <button
                      type="button"
                      onClick={createPermanent}
                      disabled={pending}
                      className={`mt-4 ${primaryBtn}`}
                    >
                      {pending ? "Checking account…" : "Retry account setup"}
                    </button>
                  </>
                ) : flutterwaveEnabled && fundingBvnConfigured ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={createPermanent}
                      disabled={pending}
                      className={primaryBtn}
                    >
                      {pending ? "Creating account…" : "Create permanent account"}
                    </button>
                  </div>
                ) : flutterwaveEnabled ? (
                  <Notice>Permanent account setup is not configured. Please contact support.</Notice>
                ) : (
                  <Notice>New account creation is temporarily unavailable. Your existing account remains active for payments.</Notice>
                )}
                {permanentAccountResult &&
                  !(
                    permanentAccount?.status === "active" &&
                    permanentAccount.accountNumber === permanentAccountResult.accountNumber
                  ) && <AccountDetails account={permanentAccountResult} />}
              </section>
            )}

            {!paymentPointEnabled && !paymentPointAccount && !flutterwaveEnabled && !permanentAccount && (
              <section className={cardClass}>
                <Notice>Bank transfer funding is temporarily unavailable. Please check back shortly.</Notice>
              </section>
            )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-[#C8432B] px-4 py-3 text-sm text-[#C8432B]">
          {error}
        </p>
      )}
    </div>
  );
}
