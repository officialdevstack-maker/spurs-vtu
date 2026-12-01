"use client";

import { useState, useTransition } from "react";
import {
  createPaymentPointTemporaryFundingAccount,
  createPaymentPointFundingAccount,
  createPermanentFundingAccount,
  createTemporaryFundingAccount,
  type FundingAccountResult,
} from "@/app/fund-wallet/actions";
import { Tabs, type TabItem } from "@/components/admin/tabs";
import { CopyButton } from "@/components/dashboard/copy-button";
import type { FundingIntent, PaymentPointAccount } from "@/lib/db/wallet";
import { formatNaira } from "@/lib/format";

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";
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

type TemporaryResult = FundingAccountResult & { amount: number; reference: string };
type TabId = "permanent" | "onetime" | "pending";
type Provider = "flutterwave" | "paymentpoint";

const STATUS_LABEL: Record<FundingIntent["status"], string> = {
  creating: "Preparing",
  pending: "Awaiting transfer",
  review: "Under review",
  completed: "Completed",
  failed: "Failed",
};

const STATUS_STYLE: Record<FundingIntent["status"], string> = {
  creating: "bg-gray-200 text-gray-700 dark:bg-white/10 dark:text-[#B9C8CB]",
  pending: "bg-[#FFF8E1] text-[#8A6100] dark:bg-[#F2B632]/15 dark:text-[#F2B632]",
  review: "bg-[#FFF8E1] text-[#8A6100] dark:bg-[#F2B632]/15 dark:text-[#F2B632]",
  completed: "bg-[#E6F4EC] text-[#1E8E4F] dark:bg-[#4CC38A]/15 dark:text-[#4CC38A]",
  failed: "bg-[#C8432B]/10 text-[#C8432B]",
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

function TemporaryResultCard({ result }: { result: TemporaryResult }) {
  return (
    <div className="mt-4 rounded-xl border border-[#F2B632]/60 bg-[#FFF8E1] p-4 dark:bg-[#F2B632]/10">
      <p className="font-semibold">Transfer exactly {formatNaira(result.amount)}</p>
      <AccountDetails account={result} />
      <p className={`mt-3 text-xs ${mutedText}`}>
        Reference: <span className="font-mono">{result.reference}</span>
      </p>
    </div>
  );
}

function AmountForm({
  inputId,
  amount,
  onAmountChange,
  minimumKobo,
  pending,
  onSubmit,
}: {
  inputId: string;
  amount: string;
  onAmountChange: (value: string) => void;
  minimumKobo: number;
  pending: boolean;
  onSubmit: () => void;
}) {
  return (
    <>
      <label htmlFor={inputId} className="mt-4 block text-sm font-medium">
        Amount (₦)
      </label>
      <input
        id={inputId}
        type="number"
        inputMode="decimal"
        autoComplete="off"
        placeholder="5000"
        min={minimumKobo / 100}
        max="1000000"
        step="0.01"
        value={amount}
        onChange={(event) => onAmountChange(event.target.value.replace(/[^\d.]/g, "").slice(0, 10))}
        className={fieldClass}
      />
      <p className={`mt-2 text-xs ${mutedText}`}>Minimum deposit: {formatNaira(minimumKobo / 100)}</p>
      <button
        type="button"
        onClick={onSubmit}
        disabled={pending || !amount || Number(amount) * 100 < minimumKobo}
        className={`mt-4 ${primaryBtn}`}
      >
        {pending ? "Creating account…" : "Create one-time account"}
      </button>
    </>
  );
}

export function FundingPanel({
  balance,
  permanentAccount,
  flutterwaveEnabled,
  paymentPointAccount,
  paymentPointEnabled,
  paymentPointMinimumKobo,
  paymentPointPendingIntents,
  pendingIntents,
  flutterwaveMinimumKobo,
}: {
  balance: number | null;
  permanentAccount: PermanentAccountView | null;
  flutterwaveEnabled: boolean;
  paymentPointAccount: PaymentPointAccount | null;
  paymentPointEnabled: boolean;
  paymentPointMinimumKobo: number;
  paymentPointPendingIntents: FundingIntent[];
  pendingIntents: FundingIntent[];
  flutterwaveMinimumKobo: number;
}) {
  const [tab, setTab] = useState<TabId>("permanent");
  const [provider, setProvider] = useState<Provider>(paymentPointEnabled ? "paymentpoint" : "flutterwave");
  const [bvn, setBvn] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentPointAmount, setPaymentPointAmount] = useState("");
  const [permanentAccountResult, setPermanentAccountResult] = useState<FundingAccountResult | null>(null);
  const [paymentPointAccountResult, setPaymentPointAccountResult] = useState<FundingAccountResult | null>(null);
  const [paymentPointTemporaryResult, setPaymentPointTemporaryResult] = useState<TemporaryResult | null>(null);
  const [temporaryAccountResult, setTemporaryAccountResult] = useState<TemporaryResult | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function createPermanent() {
    setError("");
    setPermanentAccountResult(null);
    startTransition(async () => {
      try {
        const result = await createPermanentFundingAccount(bvn);
        if (result.ok) {
          setPermanentAccountResult(result.value);
          setBvn("");
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't create your account. Please try again.");
      }
    });
  }

  function createTemporary() {
    setError("");
    setTemporaryAccountResult(null);
    startTransition(async () => {
      try {
        const result = await createTemporaryFundingAccount(amount);
        if (result.ok) {
          setTemporaryAccountResult(result.value);
          setAmount("");
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't create a temporary account. Please try again.");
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

  function createPaymentPointTemporary() {
    setError("");
    setPaymentPointTemporaryResult(null);
    startTransition(async () => {
      try {
        const result = await createPaymentPointTemporaryFundingAccount(paymentPointAmount);
        if (result.ok) {
          setPaymentPointTemporaryResult(result.value);
          setPaymentPointAmount("");
        } else {
          setError(result.error);
        }
      } catch {
        setError("We couldn't create a one-time account. Please try again.");
      }
    });
  }

  const allIntents = [
    ...paymentPointPendingIntents.map((intent) => ({ intent, source: "paymentpoint" as const })),
    ...pendingIntents.map((intent) => ({ intent, source: "flutterwave" as const })),
  ];
  const openCount = allIntents.filter(({ intent }) =>
    ["creating", "pending", "review"].includes(intent.status),
  ).length;

  const tabs: TabItem[] = [
    { id: "permanent", label: "Bank transfer" },
    { id: "onetime", label: "One-time deposit" },
    {
      id: "pending",
      label: (
        <span className="inline-flex items-center gap-2">
          Recent
          {openCount > 0 && (
            <span className="rounded-full bg-[#F2B632] px-2 py-0.5 text-xs font-semibold text-[#12343B]">
              {openCount}
            </span>
          )}
        </span>
      ),
    },
  ];

  const showProviderSwitch = paymentPointEnabled && flutterwaveEnabled;
  const providerTabs: TabItem[] = [
    { id: "paymentpoint", label: "Option 1" },
    { id: "flutterwave", label: "Option 2" },
  ];
  const activeProvider: Provider = showProviderSwitch
    ? provider
    : paymentPointEnabled
      ? "paymentpoint"
      : "flutterwave";
  const canCreateOneTime = paymentPointEnabled || flutterwaveEnabled;

  function changeTab(id: string) {
    setError("");
    setTab(id as TabId);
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

      <Tabs label="Funding method" tabs={tabs} value={tab} onChange={changeTab}>
        {tab === "permanent" && (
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
                  <Notice>Account setup is in progress. Refresh shortly; if it does not appear, you can retry.</Notice>
                ) : paymentPointEnabled ? (
                  <button type="button" onClick={createPaymentPoint} disabled={pending} className={`mt-4 ${primaryBtn}`}>
                    {pending ? "Creating account…" : "Create repeat-transfer account"}
                  </button>
                ) : (
                  <Notice>New account creation is temporarily unavailable. Your existing account remains active for payments.</Notice>
                )}
                {paymentPointAccountResult && <AccountDetails account={paymentPointAccountResult} />}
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
                  Use this account number for future bank transfers. Your BVN is securely sent to our payment provider for
                  account verification and is not saved by VTU.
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
                  <Notice>Account setup is in progress. Refresh this page shortly.</Notice>
                ) : flutterwaveEnabled ? (
                  <div className="mt-4">
                    <label htmlFor="funding-bvn" className="text-sm font-medium">
                      Your BVN
                    </label>
                    <input
                      id="funding-bvn"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={11}
                      value={bvn}
                      onChange={(event) => setBvn(event.target.value.replace(/\D/g, "").slice(0, 11))}
                      className={fieldClass}
                      aria-describedby="funding-bvn-note"
                    />
                    <p id="funding-bvn-note" className={`mt-2 text-xs ${mutedText}`}>
                      Enter the BVN associated with your own name. Do not enter another person&apos;s BVN.
                    </p>
                    <button
                      type="button"
                      onClick={createPermanent}
                      disabled={pending || bvn.length !== 11}
                      className={`mt-4 ${primaryBtn}`}
                    >
                      {pending ? "Creating account…" : "Create permanent account"}
                    </button>
                  </div>
                ) : (
                  <Notice>New account creation is temporarily unavailable. Your existing account remains active for payments.</Notice>
                )}
                {permanentAccountResult && <AccountDetails account={permanentAccountResult} />}
              </section>
            )}

            {!paymentPointEnabled && !paymentPointAccount && !flutterwaveEnabled && !permanentAccount && (
              <section className={cardClass}>
                <Notice>Bank transfer funding is temporarily unavailable. Please check back shortly.</Notice>
              </section>
            )}
          </div>
        )}

        {tab === "onetime" && (
          <section className={cardClass}>
            <SectionHeading title="One-time transfer account">
              Create an account for one deposit. Transfer exactly the amount shown while the account is active.
            </SectionHeading>

            {!canCreateOneTime ? (
              <Notice>New account creation is temporarily unavailable. Existing accounts remain active for payments.</Notice>
            ) : (
              <>
                {showProviderSwitch && (
                  <div className="mt-4">
                    <Tabs
                      label="One-time account option"
                      variant="pill"
                      tabs={providerTabs}
                      value={activeProvider}
                      onChange={(id) => {
                        setError("");
                        setProvider(id as Provider);
                      }}
                    >
                      {null}
                    </Tabs>
                  </div>
                )}

                {activeProvider === "paymentpoint" ? (
                  <>
                    <AmountForm
                      inputId="paymentpoint-funding-amount"
                      amount={paymentPointAmount}
                      onAmountChange={setPaymentPointAmount}
                      minimumKobo={paymentPointMinimumKobo}
                      pending={pending}
                      onSubmit={createPaymentPointTemporary}
                    />
                    {paymentPointTemporaryResult && <TemporaryResultCard result={paymentPointTemporaryResult} />}
                  </>
                ) : (
                  <>
                    <AmountForm
                      inputId="funding-amount"
                      amount={amount}
                      onAmountChange={setAmount}
                      minimumKobo={flutterwaveMinimumKobo}
                      pending={pending}
                      onSubmit={createTemporary}
                    />
                    {temporaryAccountResult && <TemporaryResultCard result={temporaryAccountResult} />}
                  </>
                )}
              </>
            )}
          </section>
        )}

        {tab === "pending" && (
          <section className={cardClass}>
            <SectionHeading title="Recent one-time accounts">
              Accounts you created recently. Transfer the exact amount before the account expires.
            </SectionHeading>
            {allIntents.length === 0 ? (
              <Notice>No one-time accounts yet. Create one from the One-time deposit tab.</Notice>
            ) : (
              <ul className="mt-4 space-y-3">
                {allIntents.map(({ intent, source }) => (
                  <li key={`${source}-${intent.reference}`} className="rounded-xl bg-gray-100 p-4 text-sm dark:bg-white/5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold tabular-nums">{formatNaira(intent.amountKobo / 100)}</p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[intent.status]}`}
                      >
                        {STATUS_LABEL[intent.status]}
                      </span>
                    </div>
                    {intent.accountNumber && (
                      <p className="mt-1">
                        {intent.bankName} · <span className="font-semibold tabular-nums">{intent.accountNumber}</span>
                      </p>
                    )}
                    {intent.expiresAt && (
                      <p className={`mt-1 text-xs ${mutedText}`}>Expires {new Date(intent.expiresAt).toLocaleString()}</p>
                    )}
                    <p className={`mt-1 break-all font-mono text-xs ${mutedText}`}>{intent.reference}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </Tabs>

      {error && (
        <p role="alert" className="rounded-xl border border-[#C8432B] px-4 py-3 text-sm text-[#C8432B]">
          {error}
        </p>
      )}
    </div>
  );
}
