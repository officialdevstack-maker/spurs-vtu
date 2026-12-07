import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { getAdminAccess, requirePermission } from "@/lib/admin/auth";
import { getAdminTransaction } from "@/lib/db/transactions";
import { formatNaira, formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Transaction details | Spur VTU" };

const card = "rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5";
const muted = "text-gray-600 dark:text-[#9FB3B7]";
const h2 = "font-[family-name:var(--font-display)] text-lg font-bold";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={`text-sm ${muted}`}>{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

export default async function AdminTransactionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requirePermission("transactions.view");
  const { permissions } = await getAdminAccess();
  const { id } = await params;
  const transaction = await getAdminTransaction(id);
  if (!transaction) notFound();

  const customerLabel = transaction.customerName || transaction.username || transaction.email || "Unnamed customer";
  const statusLabel = transaction.status === "success" ? "Successful" : transaction.status === "pending" ? "Pending" : "Failed";
  const amountPrefix = transaction.direction === "credit" ? "+" : "−";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-3">
        <Link
          href="/admin/transactions/list"
          className="inline-flex items-center gap-2 rounded text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Transaction history
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
              {transaction.title}
            </h1>
            <p className={`mt-1 break-all font-[family-name:var(--font-geist-mono)] text-sm ${muted}`}>{transaction.id}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-sm font-semibold ${
              transaction.status === "success"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300"
                : transaction.status === "pending"
                  ? "bg-[#FFF3D1] text-[#7A5600] dark:bg-[#F2B632]/15 dark:text-[#F2B632]"
                  : "bg-red-100 text-red-800 dark:bg-red-400/10 dark:text-red-300"
            }`}
          >
            {statusLabel}
          </span>
        </div>
      </header>

      <section className={`${card} grid gap-5 sm:grid-cols-2 lg:grid-cols-4`}>
        <div>
          <p className={`text-sm ${muted}`}>Amount</p>
          <p className={`mt-1 font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums ${transaction.direction === "credit" ? "text-[#1E8E4F] dark:text-[#4CC38A]" : ""}`}>
            {amountPrefix}{formatNaira(transaction.amount)}
          </p>
        </div>
        <Field label="Service">{transaction.service}</Field>
        <Field label="Direction">{transaction.direction === "credit" ? "Credit" : "Debit"}</Field>
        <Field label="Platform">{transaction.platform}</Field>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className={h2}>Transaction</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Details">{transaction.detail || "None recorded"}</Field>
            <Field label="Phone number">{transaction.phone || "None recorded"}</Field>
            <Field label="Network">{transaction.networkName || "None recorded"}</Field>
            <Field label="Plan">{transaction.planName || "None recorded"}</Field>
            <Field label="Provider">{transaction.providerName || "None recorded"}</Field>
            <Field label="Cost">{transaction.cost === null ? "Not recorded" : formatNaira(transaction.cost)}</Field>
            <Field label="Cashback used">{formatNaira(transaction.cashbackUsed)}</Field>
            <Field label="Wallet debited">{transaction.debited ? "Yes" : "No"}</Field>
            <Field label="Refunded">{transaction.refunded ? "Yes" : "No"}</Field>
            <Field label="Created">{formatWhen(transaction.at)}</Field>
            <Field label="Last updated">{formatWhen(transaction.updatedAt)}</Field>
          </dl>
        </section>

        <section className={card}>
          <h2 className={h2}>Customer</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              {permissions.has("customers.view") ? (
                <Link
                  href={`/admin/users/${encodeURIComponent(transaction.customerId)}`}
                  className="underline-offset-4 hover:underline"
                >
                  {customerLabel}
                </Link>
              ) : (
                customerLabel
              )}
            </Field>
            <Field label="Username">{transaction.username ? `@${transaction.username}` : "None recorded"}</Field>
            <Field label="Email">{transaction.email || "None recorded"}</Field>
            <Field label="Customer ID">
              <span className="font-[family-name:var(--font-geist-mono)] text-xs">{transaction.customerId}</span>
            </Field>
          </dl>
        </section>
      </div>

      {(transaction.failureReason || transaction.providerResponse) && (
        <section className={card}>
          <h2 className={h2}>Processing details</h2>
          <dl className="mt-4 space-y-4">
            {transaction.failureReason && <Field label="Failure reason">{transaction.failureReason}</Field>}
            {transaction.providerResponse && (
              <Field label="Provider response">
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-gray-100 p-3 font-[family-name:var(--font-geist-mono)] text-xs dark:bg-white/10">
                  {transaction.providerResponse}
                </pre>
              </Field>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
