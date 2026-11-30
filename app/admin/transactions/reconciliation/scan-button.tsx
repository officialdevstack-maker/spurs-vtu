"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary } from "@/components/admin/modal";
import { scanPendingTransactions } from "./actions";

export function ScanPendingButton() {
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function scan() {
    setMessage("");
    startTransition(async () => {
      try {
        const result = await scanPendingTransactions();
        setMessage(result.ok ? result.message : result.error);
        if (result.ok) router.refresh();
      } catch (error) {
        console.error("[reconciliation] Manual scan request failed", error);
        setMessage("Could not scan pending transactions. Try again.");
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button type="button" className={btnPrimary} disabled={isPending} onClick={scan}>
        {isPending ? "Scanning..." : "Scan pending now"}
      </button>
      {message ? <p role="status" aria-live="polite" className="max-w-sm text-right text-sm text-gray-600 dark:text-[#9FB3B7]">{message}</p> : null}
    </div>
  );
}
