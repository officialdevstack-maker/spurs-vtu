"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal, btnDanger, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import {
  creditWalletFunding,
  markWalletFundingUnreceived,
  requeryItem,
  resolveLateSuccess,
  resolveStuck,
  type ReconResult,
} from "./actions";

type Props = {
  id: string;
  kind: "late_success" | "stuck_pending" | "wallet_funding";
  fundingProvider: "flutterwave" | "paymentpoint" | null;
  paymentTransactionId: string | null;
  receivedAmount: number | null;
  hasPaymentRecord: boolean;
};

export function ReconciliationActions(props: Props) {
  if (props.kind === "wallet_funding") return <WalletFundingActions {...props} />;
  return <PurchaseReconciliationActions id={props.id} kind={props.kind} />;
}

function PurchaseReconciliationActions({ id, kind }: Pick<Props, "id" | "kind">) {
  const [open, setOpen] = useState<"requery" | "recharge" | "write_off" | "success" | "failed" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function close() {
    if (!isPending) {
      setOpen(null);
      setReason("");
      setError("");
    }
  }

  function run(action: () => Promise<ReconResult>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setOpen(null);
        setReason("");
        router.refresh();
      } catch {
        setError("Could not complete that action. Please try again.");
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={btnGhost} onClick={() => setOpen("requery")}>Requery</button>
        {kind === "late_success" ? (
          <>
            <button type="button" className={btnPrimary} onClick={() => setOpen("recharge")}>Re-charge</button>
            <button type="button" className={btnGhost} onClick={() => setOpen("write_off")}>Write off</button>
          </>
        ) : (
          <>
            <button type="button" className={btnPrimary} onClick={() => setOpen("success")}>Confirm success</button>
            <button type="button" className={btnDanger} onClick={() => setOpen("failed")}>Fail and refund</button>
          </>
        )}
      </div>
      {open ? (
        <Modal
          title={
            open === "requery" ? "Requery provider" :
            open === "recharge" ? "Re-charge customer?" :
            open === "write_off" ? "Write off late success?" :
            open === "success" ? "Confirm successful order?" : "Fail and refund order?"
          }
          onClose={close}
        >
          {open !== "requery" ? (
            <label className="block">
              <span className="mb-2 block text-sm font-medium">Resolution reason</span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={200}
                rows={3}
                className={inputClass()}
                placeholder="Explain why this resolution was chosen"
              />
            </label>
          ) : (
            <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
              Ask the provider for a current status. Unknown, pending and error replies will not settle the order.
            </p>
          )}
          {error ? <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p> : null}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={isPending} onClick={close}>Cancel</button>
            {open === "requery" ? (
              <button type="button" className={btnPrimary} disabled={isPending} onClick={() => run(() => requeryItem(id))}>
                {isPending ? "Checking..." : "Requery"}
              </button>
            ) : kind === "late_success" ? (
              <button
                type="button"
                className={open === "recharge" ? btnPrimary : btnGhost}
                disabled={isPending}
                onClick={() => run(() => resolveLateSuccess(id, open === "recharge" ? "recharge" : "write_off", reason))}
              >
                {isPending ? "Saving..." : open === "recharge" ? "Re-charge customer" : "Write off"}
              </button>
            ) : (
              <button
                type="button"
                className={open === "success" ? btnPrimary : btnDanger}
                disabled={isPending}
                onClick={() => run(() => resolveStuck(id, open === "success" ? "success" : "failed", reason))}
              >
                {isPending ? "Saving..." : open === "success" ? "Confirm success" : "Fail and refund"}
              </button>
            )}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function WalletFundingActions({
  id,
  fundingProvider,
  paymentTransactionId,
  receivedAmount,
  hasPaymentRecord,
}: Props) {
  const [open, setOpen] = useState<"credit" | "not_received" | null>(null);
  const [providerTransactionId, setProviderTransactionId] = useState(paymentTransactionId ?? "");
  const [actualAmount, setActualAmount] = useState(receivedAmount?.toFixed(2) ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function close() {
    if (isPending) return;
    setOpen(null);
    setReason("");
    setError("");
  }

  function run(action: () => Promise<ReconResult>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setOpen(null);
        setReason("");
        router.refresh();
      } catch {
        setError("Could not complete that action. Please check the provider record and try again.");
      }
    });
  }

  const providerName = fundingProvider === "paymentpoint" ? "PaymentPoint" : "Flutterwave";

  return (
    <>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={btnPrimary} onClick={() => setOpen("credit")}>
          Credit verified
        </button>
        {!hasPaymentRecord ? (
          <button type="button" className={btnGhost} onClick={() => setOpen("not_received")}>
            Mark not received
          </button>
        ) : null}
      </div>
      {open ? (
        <Modal
          title={open === "credit" ? "Credit verified wallet funding?" : "Mark wallet funding not received?"}
          onClose={close}
        >
          {open === "credit" ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
                First verify the payment in {providerName}. The actual received amount is used to calculate the configured deposit fee.
              </p>
              <label className="block text-sm font-medium">
                Provider transaction ID
                <input
                  value={providerTransactionId}
                  onChange={(event) => setProviderTransactionId(event.target.value)}
                  maxLength={200}
                  className={`${inputClass()} mt-2`}
                  autoComplete="off"
                />
              </label>
              <label className="block text-sm font-medium">
                Actual amount received (NGN)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={actualAmount}
                  onChange={(event) => setActualAmount(event.target.value)}
                  className={`${inputClass()} mt-2`}
                />
              </label>
            </div>
          ) : (
            <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
              Only use this after checking {providerName} and confirming that no payment was received.
            </p>
          )}
          <label className="mt-4 block text-sm font-medium">
            Verification / resolution reason
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              rows={3}
              className={`${inputClass()} mt-2 h-auto py-3`}
              placeholder="Record what you verified with the provider"
            />
          </label>
          {error ? <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p> : null}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={isPending} onClick={close}>Cancel</button>
            {open === "credit" ? (
              <button
                type="button"
                className={btnPrimary}
                disabled={isPending}
                onClick={() => run(() => creditWalletFunding(id, providerTransactionId, actualAmount, reason))}
              >
                {isPending ? "Crediting..." : "Credit wallet"}
              </button>
            ) : (
              <button
                type="button"
                className={btnDanger}
                disabled={isPending}
                onClick={() => run(() => markWalletFundingUnreceived(id, reason))}
              >
                {isPending ? "Saving..." : "Mark not received"}
              </button>
            )}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
