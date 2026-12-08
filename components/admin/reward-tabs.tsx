import Link from "next/link";

export function RewardTabs({
  base,
  tabs,
  active,
}: {
  base: string;
  tabs: { id: string; label: string }[];
  active: string;
}) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Sections" className="no-scrollbar -mx-1 overflow-x-auto">
      <ul className="flex w-max min-w-full gap-1 border-b border-gray-200 px-1 dark:border-white/10">
        {tabs.map((tab) => {
          const current = tab.id === active;
          return (
            <li key={tab.id}>
              <Link
                href={`${base}?tab=${tab.id}`}
                aria-current={current ? "page" : undefined}
                className={`-mb-px block whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632] ${
                  current
                    ? "border-[#12343B] text-[#12343B] dark:border-[#F2B632] dark:text-[#F2B632]"
                    : "border-transparent text-gray-600 hover:text-gray-900 dark:text-[#9FB3B7] dark:hover:text-white"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
