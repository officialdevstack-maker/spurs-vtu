"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { markWelcomeSeen } from "@/app/dashboard/welcome-actions";

export function WelcomeModal({ title, body, ctaLabel, ctaHref, version }: { title: string; body: string; ctaLabel: string; ctaHref: string; version: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const dismissing = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function dismiss(destination?: string) {
    if (dismissing.current) return;
    dismissing.current = true;
    setPending(true);
    setError("");

    try {
      if (!(await markWelcomeSeen(version))) {
        setError("We couldn't save that you dismissed this message. Please try again.");
        return;
      }
      ref.current?.close();
      if (destination) router.push(destination);
    } catch {
      setError("We couldn't save that you dismissed this message. Please try again.");
    } finally {
      if (ref.current?.open) {
        dismissing.current = false;
        setPending(false);
      }
    }
  }

  return (
    <dialog ref={ref} onCancel={(event) => { event.preventDefault(); void dismiss(); }} aria-labelledby="welcome-title" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-6 text-[#12343B] shadow-2xl backdrop:bg-black/50 dark:bg-[#10262B] dark:text-[#EEF3F4]">
      <Image src="/logo.png" alt="" width={44} height={44} className="rounded-xl" />
      <h2 id="welcome-title" className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight">{title}</h2>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-600 dark:text-[#9FB3B7]">{body}</p>
      {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        {ctaLabel && ctaHref && (
          <Link href={ctaHref} aria-disabled={pending} onClick={(event) => { event.preventDefault(); void dismiss(ctaHref); }} className="inline-flex h-11 items-center justify-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B] outline-none hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] aria-disabled:cursor-not-allowed aria-disabled:opacity-60 dark:focus-visible:ring-[#F2B632]">{ctaLabel}</Link>
        )}
        <button type="button" disabled={pending} onClick={() => void dismiss()} className="inline-flex h-11 items-center justify-center rounded-xl text-sm font-medium text-gray-600 outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:cursor-not-allowed disabled:opacity-60 dark:text-[#9FB3B7] dark:hover:bg-white/5 dark:focus-visible:ring-[#F2B632]">{pending ? "Saving..." : ctaLabel ? "Maybe later" : "Got it"}</button>
      </div>
    </dialog>
  );
}
