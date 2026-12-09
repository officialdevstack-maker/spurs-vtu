"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchOnline } from "@/app/admin/online-actions";
import type { OnlineSnapshot } from "@/lib/admin/online-users";
import { customerUrl } from "@/lib/admin/customer-detail";
import { formatNumber } from "@/lib/format";

const POLL_MS = 30_000;

function ago(iso: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  return seconds < 60 ? "just now" : `${Math.floor(seconds / 60)} min ago`;
}

export function OnlineUsers({ initial }: { initial: OnlineSnapshot }) {
  const [data, setData] = useState(initial);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await fetchOnline();
        if (!stopped) setData(next);
      } catch {
        // Keep the last successful snapshot when the refresh fails.
      }
    };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return (
    <section
      aria-labelledby="online-users"
      className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-6"
    >
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id="online-users" className="font-[family-name:var(--font-display)] text-xl font-bold">
          Online now
        </h2>
        <span className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums">
          <span aria-hidden="true" className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#4CC38A] opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2.5 rounded-full bg-[#1E8E4F] dark:bg-[#4CC38A]" />
          </span>
          {formatNumber(data.count)}
        </span>
      </header>
      <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">Active in the last {data.windowMinutes} minutes</p>

      {data.users.length === 0 ? (
        <p className="mt-4 text-sm text-gray-600 dark:text-[#9FB3B7]">Nobody is online right now.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-white/10" aria-live="polite">
          {data.users.map((user) => (
            <li key={user.id}>
              <Link
                href={customerUrl(user.id)}
                className="flex items-center gap-3 rounded-lg py-2.5 outline-none hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:hover:bg-white/5 dark:focus-visible:ring-[#F2B632]"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gray-100 text-xs font-semibold dark:bg-white/10">
                  {(user.name ?? user.username ?? "?").charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{user.name ?? user.username ?? "Customer"}</span>
                  {user.username && <span className="block truncate text-xs text-gray-600 dark:text-[#9FB3B7]">@{user.username}</span>}
                </span>
                <span className="shrink-0 text-xs text-gray-600 dark:text-[#9FB3B7]">{ago(user.lastSeenAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.count > data.users.length && (
        <p className="mt-2 text-xs text-gray-600 dark:text-[#9FB3B7]">
          +{formatNumber(data.count - data.users.length)} more
        </p>
      )}
    </section>
  );
}
