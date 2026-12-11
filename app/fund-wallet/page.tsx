import type { Metadata } from "next";
import { connection } from "next/server";
import { FundingPanel } from "@/components/funding/funding-panel";
import {
  getFlutterwaveAccount,
  getPaymentPointAccount,
} from "@/lib/db/wallet";
import { getCustomerFundingPromo } from "@/lib/db/funding-promotions";
import { getNairaBalance } from "@/lib/wallet";
import { requireSpursUser } from "@/lib/spurs";

export const metadata: Metadata = { title: "Fund wallet | Spur VTU" };
export const instant = false;

export default async function FundWalletPage() {
  await connection();
  const user = await requireSpursUser();
  const [
    balance,
    permanentAccount,
    paymentPointAccount,
    activeFundingPromo,
  ] = await Promise.all([
    getNairaBalance(user.sub),
    getFlutterwaveAccount(user.sub),
    getPaymentPointAccount(user.sub),
    getCustomerFundingPromo(user.sub),
  ]);
  const accountView = permanentAccount
    ? {
        accountNumber: permanentAccount.accountNumber,
        bankName: permanentAccount.bankName,
        accountName: permanentAccount.accountName,
        status: permanentAccount.status,
      }
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Fund your wallet</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Use the bank-transfer account shown below for repeat deposits. Your balance updates after each transfer is confirmed.
        </p>
      </header>
      <FundingPanel
        balance={balance}
        permanentAccount={accountView}
        paymentPointAccount={paymentPointAccount}
        activeFundingPromo={activeFundingPromo}
      />
    </div>
  );
}
