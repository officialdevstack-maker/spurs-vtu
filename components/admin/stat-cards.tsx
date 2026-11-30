import { Banknote, Building2, Landmark, PackageCheck, Receipt, Users, type LucideIcon } from "lucide-react";
import { formatNaira, formatNumber } from "@/lib/format";
import type { AdminOverview } from "@/lib/admin/overview-data";

type Stat = { label: string; value: string; note: string; icon: LucideIcon; iconClass: string };

export function StatCards({ data }: { data: AdminOverview }) {
  const stats: Stat[] = [
    {
      label: "Sales today",
      value: formatNaira(data.today.revenue),
      note: "Successful purchases only",
      icon: Banknote,
      iconClass: "bg-[#FFF3D1] text-[#7A5600] dark:bg-[#F2B632]/15 dark:text-[#F2B632]",
    },
    {
      label: "Data sold today",
      value: `${formatNumber(data.today.dataVolumeGb)} GB`,
      note: "Successful data volume",
      icon: PackageCheck,
      iconClass: "bg-[#E7F4F3] text-[#176B68] dark:bg-[#4CC38A]/15 dark:text-[#4CC38A]",
    },
    {
      label: "Transactions today",
      value: formatNumber(data.today.transactions),
      note:
        data.today.transactions === 0
          ? "No purchases yet today"
          : `${(data.today.successRate * 100).toFixed(1)}% of settled orders successful`,
      icon: Receipt,
      iconClass: "bg-[#EAF0FF] text-[#37569A] dark:bg-[#8DAAFF]/15 dark:text-[#AFC2FF]",
    },
    {
      label: "Total users",
      value: formatNumber(data.users.total),
      note: `+${formatNumber(data.users.newThisWeek)} this week`,
      icon: Users,
      iconClass: "bg-[#E6F4EC] text-[#14693A] dark:bg-[#4CC38A]/15 dark:text-[#4CC38A]",
    },
    {
      label: "Wallet float",
      value: data.walletFloat === null ? "Unavailable" : formatNaira(data.walletFloat),
      note: data.walletFloat === null ? "VTU wallet total is unavailable" : "Held across VTU wallets",
      icon: Landmark,
      iconClass: "bg-[#F1EAFE] text-[#6840A6] dark:bg-[#B69AE8]/15 dark:text-[#C7AEF4]",
    },
    ...(data.providerBalance
      ? [{
          label: "Total provider balance",
          value: data.providerBalance.total === null ? "Unavailable" : formatNaira(data.providerBalance.total),
          note: data.providerBalance.providersWithBalance === 0
            ? "No provider balances recorded yet"
            : `Latest balances across ${formatNumber(data.providerBalance.providersWithBalance)} providers`,
          icon: Building2,
          iconClass: "bg-[#FCEBE5] text-[#A44918] dark:bg-[#F2916D]/15 dark:text-[#F5A98D]",
        }]
      : []),
  ];

  return (
    <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {stats.map(({ label, value, note, icon: Icon, iconClass }) => (
        <div
          key={label}
          className="group relative min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-white/10 dark:bg-white/5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">{label}</p>
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${iconClass}`}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-4 truncate font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums sm:text-3xl">
            {value}
          </p>
          <p className="mt-2 text-sm text-gray-600 dark:text-[#9FB3B7]">{note}</p>
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-[#F2B632] via-[#F2B632]/35 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      ))}
    </section>
  );
}
