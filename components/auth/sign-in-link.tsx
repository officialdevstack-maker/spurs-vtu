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
  );
}
