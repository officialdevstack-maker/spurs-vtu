import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { percentChange, type Compared } from "@/lib/admin/overview-pulse";

export function DeltaBadge({
  compared,
  versus,
  onDark = false,
}: {
  compared: Compared;
  versus: string;
  onDark?: boolean;
}) {
  const change = percentChange(compared);
  if (change === null) {
    return <span className={`text-xs ${onDark ? "text-white/50" : "text-gray-500 dark:text-[#9FB3B7]"}`}>No data {versus}</span>;
  }

  const up = change > 0;
  const flat = change === 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const tone = flat
    ? onDark ? "text-white/70" : "text-gray-600 dark:text-[#9FB3B7]"
    : up
      ? onDark ? "text-[#4CC38A]" : "text-[#14693A] dark:text-[#4CC38A]"
      : onDark ? "text-[#F5A98D]" : "text-[#A43A27] dark:text-[#F2917E]";

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-tight">
      <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${tone}`}>
        <Icon className="size-3.5" aria-hidden="true" />
        {flat ? "0%" : `${Math.abs(change)}%`}
        <span className="sr-only">{flat ? "no change" : up ? "up" : "down"}</span>
      </span>
      <span className={onDark ? "text-white/50" : "text-gray-500 dark:text-[#9FB3B7]"}>{versus}</span>
    </span>
  );
}
