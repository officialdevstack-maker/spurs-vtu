import { AdjustCashbackForm } from "@/components/admin/cashback/adjust-form";
import { RevokeReferralButton } from "@/components/admin/referrals/revoke-button";
import { getCashbackLiability, listAdminCashbackLedger } from "@/lib/db/cashback";
import { listReferrals } from "@/lib/db/referrals";
import { formatNaira, formatWhen } from "@/lib/format";

const LABEL = {
  earn: "Earned",
  spend: "Spent",
  restore: "Restored",
  referral: "Referral",
  adjust: "Adjusted",
  app_reward: "App reward",
} as const;

const card = "overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5";
const muted = "text-gray-600 dark:text-[#9FB3B7]";
const head = "bg-gray-100 text-xs uppercase tracking-wide text-gray-600 dark:bg-white/5 dark:text-[#9FB3B7]";

export async function ActivityTab({
  canManage,
  canAdjust,
}: {
  canManage: boolean;
  canAdjust: boolean;
}) {
  const [entries, liability, referrals] = await Promise.all([
    listAdminCashbackLedger(),
    getCashbackLiability(),
    listReferrals(),
  ]);

  return (
    <div className="space-y-10">
      <section aria-labelledby="cashback-ledger" className="space-y-4">
        <div>
          <h2 id="cashback-ledger" className="font-[family-name:var(--font-display)] text-xl font-bold">
            Cashback ledger
          </h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Customers currently hold {formatNaira(liability)} in cashback. Latest 50 entries. Referral and app rewards land here too.
          </p>
        </div>
        {canAdjust && <AdjustCashbackForm />}
        <div className={card}>
          {entries.length === 0 ? (
            <p className={`p-6 text-sm ${muted}`}>No cashback activity yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className={head}>
                  <tr>
                    <th scope="col" className="px-5 py-3">When</th>
                    <th scope="col" className="px-5 py-3">Customer</th>
                    <th scope="col" className="px-5 py-3">Type</th>
                    <th scope="col" className="px-5 py-3">Note</th>
                    <th scope="col" className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap px-5 py-3">{formatWhen(entry.at)}</td>
                      <td className="px-5 py-3">{entry.customer}</td>
                      <td className="px-5 py-3">{LABEL[entry.source]}</td>
                      <td className={`px-5 py-3 ${muted}`}>{entry.note ?? "—"}</td>
                      <td
                        className={`px-5 py-3 text-right font-semibold tabular-nums ${
                          entry.direction === "credit" ? "text-[#1E8E4F] dark:text-[#4CC38A]" : ""
                        }`}
                      >
                        {entry.direction === "credit" ? "+" : "−"}
                        {formatNaira(entry.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="referral-activity" className="space-y-4">
        <div>
          <h2 id="referral-activity" className="font-[family-name:var(--font-display)] text-xl font-bold">
            Referrals
          </h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Who invited whom, and which referrals have been rewarded. Latest 50.
          </p>
        </div>
        <div className={card}>
          {referrals.length === 0 ? (
            <p className={`p-6 text-sm ${muted}`}>No referrals yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className={head}>
                  <tr>
                    <th scope="col" className="px-5 py-3">Friend</th>
                    <th scope="col" className="px-5 py-3">Invited by</th>
                    <th scope="col" className="px-5 py-3">Status</th>
                    <th scope="col" className="px-5 py-3">Joined</th>
                    <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                  {referrals.map((referral) => (
                    <tr key={referral.refereeId}>
                      <td className="px-5 py-3">{referral.referee}</td>
                      <td className="px-5 py-3">{referral.referrer}</td>
                      <td className="px-5 py-3">
                        {referral.status === "rewarded"
                          ? `Rewarded ${referral.rewardedAt ? formatWhen(referral.rewardedAt) : ""}`
                          : "Waiting on first purchase"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">{formatWhen(referral.at)}</td>
                      <td className="px-5 py-3 text-right">
                        {canManage && referral.status === "pending" && (
                          <RevokeReferralButton refereeId={referral.refereeId} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
