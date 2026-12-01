"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteVtuAccountDataAction } from "@/app/dashboard/profile/actions";

const card = "rounded-2xl border border-red-200 bg-white p-6 dark:border-red-400/20 dark:bg-white/5";
const muted = "text-gray-600 dark:text-[#9FB3B7]";

export function AccountDeletion() {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [pending, start] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (confirmOpen && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [confirmOpen]);

  function deleteAccountData() {
    start(async () => {
      try {
        const result = await deleteVtuAccountDataAction(confirmation);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        router.replace("/logout");
      } catch {
        toast.error("Could not delete your VTU data. Try again.");
      }
    });
  }

  return (
    <>
      <section className={card}>
        <h2 className="font-semibold">Delete VTU data</h2>
        <p className={`mt-1 text-sm ${muted}`}>
          Permanently remove your VTU account data. Your Spurs sign-in account is not deleted.
        </p>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="mt-4 h-10 rounded-xl border border-red-600 px-4 text-sm font-semibold text-red-700 outline-none hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-600 dark:text-red-300 dark:hover:bg-red-400/10"
        >
          Delete VTU data
        </button>
      </section>

      {confirmOpen && (
        <dialog
          ref={dialogRef}
          aria-labelledby="delete-vtu-title"
          aria-describedby="delete-vtu-description"
          onCancel={(event) => {
            event.preventDefault();
            if (!pending) dialogRef.current?.close();
          }}
          onClose={() => {
            setConfirmOpen(false);
            setConfirmation("");
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current && !pending) dialogRef.current.close();
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-6 text-[#12343B] shadow-2xl backdrop:bg-black/50 dark:bg-[#10262B] dark:text-[#EEF3F4]"
        >
          <h2 id="delete-vtu-title" className="font-[family-name:var(--font-display)] text-xl font-bold">
            Permanently delete your VTU data?
          </h2>
          <p id="delete-vtu-description" className={`mt-3 text-sm leading-relaxed ${muted}`}>
            This deletes your VTU profile, wallet and cashback balances, transaction history, PIN, support
            history, and locally stored funding-account data, including PaymentPoint records. Any remaining
            balances will be lost. It does not delete your Spurs sign-in or close bank accounts with payment
            providers; append-only security and audit records may remain.
          </p>
          <label htmlFor="delete-vtu-confirmation" className="mt-5 block text-sm font-medium">
            Type DELETE to confirm
          </label>
          <input
            id="delete-vtu-confirmation"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-white/15 dark:bg-[#0B1B1F]"
          />
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => dialogRef.current?.close()}
              className="h-10 rounded-xl border border-gray-300 px-4 text-sm font-semibold outline-none hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || confirmation !== "DELETE"}
              onClick={deleteAccountData}
              className="h-10 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white outline-none hover:bg-red-800 focus-visible:ring-2 focus-visible:ring-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Deleting..." : "Delete my VTU data"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
