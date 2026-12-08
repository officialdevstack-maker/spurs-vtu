import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { ageLabel, type AttentionItem } from "@/lib/admin/overview-pulse";

const TONE = {
  urgent: "bg-[#FFF1C2] text-[#5C4A12] dark:bg-[#F2B632]/15 dark:text-[#F2B632]",
  review: "bg-gray-100 text-[#12343B] dark:bg-white/10 dark:text-[#EEF3F4]",
} as const;

export function AttentionQueue({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) {
    return (
      <p role="status" className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
        <span aria-hidden="true" className="size-2 rounded-full bg-[#1E8E4F] dark:bg-[#4CC38A]" />
        Nothing needs your attention right now.
      </p>
    );
  }

  return (
    <section
      aria-labelledby="attention-queue"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/5"
    >
      <h2
        id="attention-queue"
        className="border-b border-gray-100 px-5 py-3 font-[family-name:var(--font-display)] text-base font-bold dark:border-white/10 sm:px-6"
      >
        Needs you now
      </h2>
      <ul className="divide-y divide-gray-100 dark:divide-white/10">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="group flex min-w-0 items-center gap-4 px-5 py-3.5 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#12343B] dark:hover:bg-white/5 dark:focus-visible:ring-[#F2B632] sm:px-6"
            >
              <span
                className={`grid min-w-10 shrink-0 place-items-center rounded-lg px-2 py-1 text-sm font-bold tabular-nums ${TONE[item.tone]}`}
              >
                {formatNumber(item.count)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate text-sm font-medium">{item.label}</span>
                  {item.oldestAt && (
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-white/10 dark:text-[#9FB3B7]">
                      {ageLabel(new Date(item.oldestAt))} old
                    </span>
                  )}
                </span>
                <span className="block truncate text-sm text-gray-600 dark:text-[#9FB3B7]">{item.hint}</span>
                <span className="mt-1 block truncate text-xs font-semibold text-[#1E8E4F] dark:text-[#4CC38A]">
                  {item.actionLabel}
                </span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-[#9FB3B7]"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
