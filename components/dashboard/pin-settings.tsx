"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { changePinAction, removePinAction, requestPinReset } from "@/app/pin/actions";
import { PinField } from "@/components/pin/pin-field";
import type { PinResult } from "@/lib/pin";

const muted = "text-gray-600 dark:text-[#9FB3B7]";
const btn = "h-10 rounded-xl border border-gray-300 px-4 text-sm font-medium text-[#12343B] outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60 dark:border-white/15 dark:text-[#F2B632] dark:focus-visible:ring-[#F2B632]";
const primaryBtn = "h-10 rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B] outline-none transition-colors hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-[#F2B632] dark:focus-visible:ring-offset-[#0B1B1F]";

export function PinSettings({ hasPin }: { hasPin: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "change" | "remove">("idle");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, start] = useTransition();

  function run(task: () => Promise<PinResult>, done: string) {
    start(async () => {
      try {
        const result = await task();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(done);
        setMode("idle");
        setCurrent("");
        setNext("");
        router.refresh();
      } catch {
        toast.error("Something went wrong. Try again.");
      }
    });
  }

  return (
    <tbody className="divide-y divide-gray-200 dark:divide-white/10">
      <tr>
        <th colSpan={2} className="bg-gray-50 px-4 py-3 text-left dark:bg-white/5 sm:px-6">
          <h2 className="font-semibold">Transaction PIN</h2>
        </th>
      </tr>
      <tr>
        <th scope="row" className="w-2/5 px-4 py-3 text-left font-medium align-top sm:px-6">
          PIN status
          <span className={`mt-0.5 block text-xs font-normal ${muted}`}>
            {hasPin
              ? "Used to confirm purchases and package upgrades."
              : "Purchases go through without asking for a PIN."}
          </span>
        </th>
        <td className="space-y-3 px-4 py-3 sm:px-6">
          {!hasPin ? (
            <Link href="/pin/setup" className={`${primaryBtn} inline-flex items-center`}>Turn on PIN</Link>
          ) : (
            <>
              {mode === "idle" && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={primaryBtn} onClick={() => setMode("change")}>Change PIN</button>
                  <button type="button" className={primaryBtn} onClick={() => setMode("remove")}>Turn off PIN</button>
                  <button type="button" className={primaryBtn} disabled={pending} onClick={() => run(requestPinReset, "Check your email for the reset link")}>
                    Forgot PIN? Email me a link
                  </button>
                </div>
              )}
              {mode !== "idle" && (
                <div className="max-w-xs space-y-3">
                  <PinField label="Current PIN" value={current} onChange={setCurrent} autoFocus />
                  {mode === "change" && <PinField label="New PIN" value={next} onChange={setNext} />}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={primaryBtn}
                      disabled={pending || current.length !== 4 || (mode === "change" && next.length !== 4)}
                      onClick={() => mode === "change"
                        ? run(() => changePinAction(current, next), "PIN changed")
                        : run(() => removePinAction(current), "PIN turned off")}
                    >
                      {pending ? "Saving..." : mode === "change" ? "Save new PIN" : "Turn off PIN"}
                    </button>
                    <button type="button" className={btn} disabled={pending} onClick={() => { setMode("idle"); setCurrent(""); setNext(""); }}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </td>
      </tr>
    </tbody>
  );
}
