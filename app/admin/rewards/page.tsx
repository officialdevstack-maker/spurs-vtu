import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getAdminAccess } from "@/lib/admin/auth";
import { REWARD_GROUPS } from "@/lib/admin/rewards";

export const metadata: Metadata = { title: "Rewards | Spur VTU" };

export default async function RewardsPage() {
  await connection();
  const { permissions } = await getAdminAccess();
  const groups = REWARD_GROUPS.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => permissions.has(entry.permission)),
  })).filter((group) => group.entries.length > 0);

  if (groups.length === 0) notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">Rewards</h1>
        <p className="mt-1 text-gray-600 dark:text-[#9FB3B7]">
          Manage customer incentives and promotions from one place.
        </p>
      </header>

      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`group-${group.id}`} className="space-y-4">
          <div>
            <h2 id={`group-${group.id}`} className="font-[family-name:var(--font-display)] text-xl font-bold">
              {group.label}
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">{group.summary}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {group.entries.map((entry) => (
              <article
                key={entry.href}
                className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5"
              >
                <h3 className="font-semibold">{entry.title}</h3>
                <p className="mt-1 min-h-10 text-sm text-gray-600 dark:text-[#9FB3B7]">{entry.description}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href={entry.href}
                    className="inline-flex h-10 items-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B] outline-none focus-visible:ring-2 focus-visible:ring-[#12343B]"
                  >
                    Configure
                  </Link>
                  {entry.activity && permissions.has(entry.activity.permission) && (
                    <Link
                      href={entry.activity.href}
                      className="inline-flex h-10 items-center rounded-xl border border-gray-300 px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:focus-visible:ring-[#F2B632]"
                    >
                      View activity
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
