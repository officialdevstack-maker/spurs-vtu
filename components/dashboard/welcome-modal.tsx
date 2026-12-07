"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { markWelcomeSeen } from "@/app/dashboard/welcome-actions";

export function WelcomeModal({ title, body, ctaLabel, ctaHref, version }: { title: string; body: string; ctaLabel: string; ctaHref: string; version: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const dismissing = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [dismissed]);

  async function dismiss(destination?: string) {
    if (dismissing.current) return;
    dismissing.current = true;
    setPending(true);
    setError("");
    let succeeded = false;

    try {
      if (!(await markWelcomeSeen(version))) {
        setError("We couldn't save that you dismissed this message. Please try again.");
        return;
      }
      ref.current?.close();
      setDismissed(true);
      succeeded = true;
    } catch {
      setError("We couldn't save that you dismissed this message. Please try again.");
    } finally {
      dismissing.current = false;
      setPending(false);
    }
    if (succeeded && destination) router.push(destination);
  }

  if (dismissed) return null;

  return (
    <dialog
      ref={ref}
      onCancel={(event) => { event.preventDefault(); void dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) void dismiss(); }}
      aria-labelledby="welcome-title"
      aria-describedby="welcome-description"
      className="welcome-modal relative m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 text-[#12343B] shadow-2xl backdrop:bg-black/50 sm:p-5 dark:bg-[#10262B] dark:text-[#EEF3F4]"
    >
      <div className="flex items-start justify-between gap-4">
        <Image src="/logo.png" alt="" width={44} height={44} className="shrink-0 rounded-xl" />
        <button
          type="button"
          aria-label="Close welcome message"
          disabled={pending}
          onClick={() => void dismiss()}
          className="grid size-9 shrink-0 place-items-center rounded-full text-gray-500 outline-none transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:cursor-not-allowed disabled:opacity-60 dark:text-[#9FB3B7] dark:hover:bg-white/10 dark:focus-visible:ring-[#F2B632]"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <h2 id="welcome-title" className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight">{title}</h2>
      <div id="welcome-description" className="welcome-message-content mt-2 text-sm leading-relaxed text-gray-600 dark:text-[#9FB3B7]" dangerouslySetInnerHTML={{ __html: body }} />
      {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {ctaLabel && ctaHref && (
          <Link href={ctaHref} aria-disabled={pending} onClick={(event) => { event.preventDefault(); void dismiss(ctaHref); }} className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B] outline-none transition-colors hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] aria-disabled:cursor-not-allowed aria-disabled:opacity-60 sm:w-auto dark:focus-visible:ring-[#F2B632]">{ctaLabel}</Link>
        )}
        <button type="button" disabled={pending} onClick={() => void dismiss()} className="inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-medium text-gray-600 outline-none transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto dark:text-[#9FB3B7] dark:hover:bg-white/5 dark:focus-visible:ring-[#F2B632]">{pending ? "Saving..." : ctaLabel ? "Maybe later" : "Got it"}</button>
      </div>
    </dialog>
  );
}
