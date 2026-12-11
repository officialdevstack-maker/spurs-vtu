"use client";

import { useState, useTransition } from "react";
import {
  activateFundingCode,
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

function AccountDetails({ accounts }: { accounts: FundingAccountResult[] }) {
  return (
    <div className="mt-4 rounded-xl bg-[#E6F4EC] p-4 text-sm dark:bg-[#4CC38A]/10">
      <ul className="divide-y divide-gray-200 dark:divide-white/10" aria-label="Available bank accounts">
        {accounts.map((account) => (
          <li key={`${account.bankName}-${account.accountNumber}`} className="py-4 first:pt-0 last:pb-0">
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
          </li>
        ))}
      </ul>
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
  paymentPointAccount,
  activeFundingPromo,
}: {
  balance: number | null;
  permanentAccount: PermanentAccountView | null;
  paymentPointAccount: PaymentPointAccount | null;
  activeFundingPromo: CustomerFundingPromo | null;
}) {
  const paymentPointActiveNumber =
    paymentPointAccount?.status === "active" ? paymentPointAccount.accountNumber : null;
  const permanentActiveNumber =
    permanentAccount?.status === "active" ? permanentAccount.accountNumber : null;
  const accounts: FundingAccountResult[] = [];

  if (paymentPointActiveNumber && paymentPointAccount) {
    accounts.push({
      accountNumber: paymentPointActiveNumber,
      bankName: paymentPointAccount.bankName ?? "Bank",
      accountName: paymentPointAccount.accountName ?? "",
    });
  }
  if (permanentActiveNumber && permanentAccount) {
    accounts.push({
      accountNumber: permanentActiveNumber,
      bankName: permanentAccount.bankName ?? "Bank",
      accountName: permanentAccount.accountName ?? "",
    });
  }
  const uniqueAccounts = accounts.filter(
    (account, index, list) =>
      list.findIndex(
        (candidate) =>
          candidate.accountNumber === account.accountNumber && candidate.bankName === account.bankName,
      ) === index,
  );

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
        <section className={cardClass}>
          <SectionHeading title="Bank transfer account">
            Use the account details below for repeat transfers. Payments are added to this VTU wallet after they are confirmed.
          </SectionHeading>
          {uniqueAccounts.length > 0 ? (
            <AccountDetails accounts={uniqueAccounts} />
          ) : (
            <Notice>Bank accounts are not available yet. Please check back later.</Notice>
          )}
        </section>
      </div>
    </div>
  );
}
