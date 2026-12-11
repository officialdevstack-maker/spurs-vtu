import type { Metadata } from "next";
import { connection } from "next/server";
import { SmsPurchase } from "@/components/dashboard/sms-purchase";
import { requireSpursUser } from "@/lib/spurs";
import { getCustomerForPurchase } from "@/lib/db/data-purchase";
import { getNairaBalance } from "@/lib/wallet";
import { getCashbackBalance } from "@/lib/cashback";
import { getProfileSettings } from "@/lib/db/profile";
import { getPinState } from "@/lib/db/pin";
import { getSmsSettings, pickSmsProvider } from "@/lib/db/sms";
import { SENDER_PATTERN } from "@/lib/sms-purchase";

export const metadata: Metadata = { title: "Bulk SMS | Spur VTU" };
export const instant = false;

export default async function BulkSmsPage() {
  await connection();
  const user = await requireSpursUser();
  const [customer, balance, cashback, profile, pinState, settings, providerId] = await Promise.all([
    getCustomerForPurchase(user.sub),
    getNairaBalance(user.sub),
    getCashbackBalance(user.sub),
    getProfileSettings(user.sub),
    getPinState(user.sub),
    getSmsSettings(),
    pickSmsProvider(null),
  ]);
  const sender = process.env.SMS_SENDER_ID?.trim() || process.env.TERMII_SENDER_ID?.trim() || "SpurVTU";
  const available = settings.enabled && settings.unitPrice > 0 && !!providerId && SENDER_PATTERN.test(sender);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Bulk SMS</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Send one message to multiple Nigerian mobile numbers. Each recipient is charged per message page.
        </p>
      </header>

      {customer?.status === "suspended" ? (
        <div role="status" className="max-w-2xl rounded-2xl border border-[#C8432B] bg-white p-5 dark:bg-white/5">
          <p className="font-semibold">Your account is suspended</p>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Contact support to send Bulk SMS.</p>
        </div>
      ) : !available ? (
        <div role="status" className="max-w-2xl rounded-2xl border border-dashed border-gray-300 p-8 text-center dark:border-white/15">
          <p className="font-medium">Bulk SMS isn&apos;t available right now</p>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">Please check back soon.</p>
        </div>
      ) : (
        <SmsPurchase
          balance={balance}
          cashback={cashback}
          defaultPhone={customer?.phone ?? undefined}
          defaultUseCashback={profile.useCashbackDefault}
          maxRecipients={settings.maxRecipients}
          unitPrice={settings.unitPrice}
          sender={sender}
          pinRequired={pinState.hasPin}
        />
      )}
    </div>
  );
}
