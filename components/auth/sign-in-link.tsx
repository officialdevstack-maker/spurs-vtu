"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";

export function SignInLink({
  href,
  label = "Log in with Spurs",
  loadingLabel = "Connecting to Spurs...",
  className,
  style,
}: {
  href: string;
  label?: string;
  loadingLabel?: string;
  className: string;
  style?: CSSProperties;
}) {
  const [isPending, setIsPending] = useState(false);

  return (
    <>
      <Link
        href={href}
        prefetch={false}
        aria-disabled={isPending}
        aria-busy={isPending}
        tabIndex={isPending ? -1 : undefined}
        onClick={(event) => {
          if (isPending) {
            event.preventDefault();
            return;
          }
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          setIsPending(true);
        }}
        className={`${className}${isPending ? " pointer-events-none cursor-wait opacity-70" : ""}`}
        style={style}
      >
        {isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
        <span aria-live="polite">{isPending ? loadingLabel : label}</span>
      </Link>
      {isPending && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] grid min-h-dvh place-items-center bg-[#EEF3F4] text-[#12343B] dark:bg-[#0B1B1F] dark:text-[#EEF3F4]"
        >
          <span className="sr-only">Signing you in with Spurs</span>
          <div aria-hidden="true" className="flex flex-col items-center gap-5">
            <span className="grid size-14 animate-pulse place-items-center rounded-2xl bg-[#F2B632] font-[family-name:var(--font-display)] text-2xl font-bold text-[#12343B] motion-reduce:animate-none">
              S
            </span>
            <span className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight">Spur VTU</span>
            <p className="text-sm text-[#3C5257] dark:text-[#9FB3B7]">Signing you in with Spurs...</p>
            <div className="h-1 w-28 overflow-hidden rounded-full bg-[#12343B]/10 dark:bg-white/10">
              <div className="splash-bar h-full w-1/2 animate-[splash_1s_ease-in-out_infinite] rounded-full bg-[#F2B632]" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
