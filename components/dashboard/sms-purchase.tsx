"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Field, FormError, Modal, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import { CashbackToggle } from "@/components/dashboard/cashback-toggle";
import { DiscountEventPrice } from "@/components/dashboard/discount-event-price";
import { PinDialog } from "@/components/dashboard/pin-dialog";
import { PromoCodeField } from "@/components/dashboard/promo-code-field";
import { purchaseSms } from "@/app/dashboard/bulk-sms/actions";
import type { DiscountEventPreview } from "@/app/dashboard/discount-event-actions";
import type { PromoPreview } from "@/app/dashboard/promo-actions";
import type { PurchaseResult } from "@/lib/data-purchase";
import { formatNaira } from "@/lib/format";
import { MAX_MESSAGE, parseSmsRecipients, smsPages, smsPrice } from "@/lib/sms-purchase";

export function SmsPurchase({
  balance,
  cashback,
  defaultPhone,
  defaultUseCashback,
  maxRecipients,
  unitPrice,
  sender,
  pinRequired,
}: {
  balance: number | null;
  cashback: number;
  defaultPhone?: string;
  defaultUseCashback: boolean;
  maxRecipients: number;
  unitPrice: number;
  sender: string;
  pinRequired: boolean;
}) {
  const router = useRouter();
  const [recipients, setRecipients] = useState(defaultPhone ?? "");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<PurchaseResult | null>(null);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [useCashback, setUseCashback] = useState(defaultUseCashback);
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoPreview, setPromoPreview] = useState<PromoPreview | null>(null);
  const [eventPreview, setEventPreview] = useState<DiscountEventPreview | null>(null);
  const [error, setError] = useState("");

  const parsed = useMemo(() => parseSmsRecipients(recipients), [recipients]);
  const messageText = message.trim();
  const pages = smsPages(messageText);
  const basePrice = parsed.numbers.length > 0
    ? smsPrice(parsed.numbers.length, pages, unitPrice)
    : null;
  const eventPrice = eventPreview?.ok && eventPreview.basePrice === basePrice ? eventPreview.finalPrice : null;
  const finalPrice = promoPreview?.ok && promoPreview.basePrice === basePrice
    ? promoPreview.finalPrice
    : eventPrice ?? basePrice;
  const walletPart = finalPrice === null
    ? 0
    : Math.max(0, finalPrice - (useCashback ? Math.min(cashback, finalPrice) : 0));
  const short = finalPrice !== null && balance !== null && walletPart > balance;

  function review() {
    setError("");
    if (parsed.invalid || parsed.numbers.length === 0) {
      setError("Enter valid Nigerian mobile numbers, separated by commas, spaces or new lines.");
      return;
    }
    if (parsed.numbers.length > maxRecipients) {
      setError(`You can send to up to ${maxRecipients} unique numbers at a time.`);
      return;
    }
    if (!messageText || messageText.length > MAX_MESSAGE) {
      setError(`Enter a message up to ${MAX_MESSAGE} characters.`);
      return;
    }
    if (finalPrice === null || finalPrice <= 0) {
      setError("Check the recipients and message to calculate the price.");
      return;
    }
    if (short) {
      setError("Your wallet balance is too low. Fund your wallet before sending.");
      return;
    }

    setReference(crypto.randomUUID());
    setResult(null);
    setConfirming(true);
  }

  function pay(pin?: string) {
    if (pending || !reference) return;
    setPending(true);
    setError("");
    void (async () => {
      try {
        const outcome = await purchaseSms({
          message: messageText,
          recipients,
          reference,
          useCashback,
          promoCode,
          pin,
        });
        setResult(outcome);
        if (!outcome.ok && outcome.pin) setPinError(outcome.error);
        else {
          setPinOpen(false);
          setConfirming(true);
        }
      } catch (cause) {
        console.error("[sms-purchase] Request failed", cause);
        setResult({
          ok: false,
          error: "We couldn't confirm the send. Check your transaction history and wallet before trying again.",
        });
        setPinOpen(false);
        setConfirming(true);
      } finally {
        setPending(false);
      }
    })();
  }

  function close() {
    if (pending) return;
    setConfirming(false);
    if (result?.ok && result.status === "success") {
      setRecipients("");
      setMessage("");
      router.refresh();
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <Field
        id="sms-recipients"
        label="Recipients"
        hint={`${parsed.numbers.length} unique number${parsed.numbers.length === 1 ? "" : "s"} · maximum ${maxRecipients}`}
        error={error && (parsed.invalid || parsed.numbers.length === 0 || parsed.numbers.length > maxRecipients) ? error : undefined}
      >
        <textarea
          id="sms-recipients"
          value={recipients}
          onChange={(event) => {
            setRecipients(event.target.value);
            setError("");
          }}
          rows={4}
          placeholder="0803 123 4567, 0802 123 4567"
          className={`${inputClass(!!error && (parsed.invalid || parsed.numbers.length === 0 || parsed.numbers.length > maxRecipients))} min-h-28 py-3`}
        />
      </Field>

      <Field
        id="sms-message"
        label="Message"
        hint={`${message.length}/${MAX_MESSAGE} characters · ${pages} SMS page${pages === 1 ? "" : "s"} per recipient`}
        error={error && (!messageText || messageText.length > MAX_MESSAGE) ? error : undefined}
      >
        <textarea
          id="sms-message"
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setError("");
          }}
          rows={6}
          maxLength={MAX_MESSAGE}
          placeholder="Type the message you want to send"
          className={`${inputClass(!!error && (!messageText || messageText.length > MAX_MESSAGE))} min-h-36 py-3`}
        />
      </Field>

      <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">Messages will be sent from {sender}.</p>

      <DiscountEventPrice service="sms" price={basePrice} onChange={setEventPreview} />
      <PromoCodeField
        service="sms"
        price={basePrice}
        onChange={(code, _final, preview) => {
          setPromoCode(code);
          setPromoPreview(preview);
        }}
      />

      <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-100 p-5 dark:border-white/10 dark:bg-white/5">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">You pay</p>
          <p className="font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
            {finalPrice !== null ? formatNaira(finalPrice) : "—"}
          </p>
        </div>
        {balance !== null && <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">Wallet balance: {formatNaira(balance)}</p>}
        {finalPrice !== null && <CashbackToggle balance={cashback} price={finalPrice} checked={useCashback} onChange={setUseCashback} />}
        {short && (
          <p role="alert" className="text-sm text-[#C8432B]">
            Your wallet balance is too low. <Link href="/fund-wallet" className="font-semibold underline underline-offset-4">Fund wallet</Link>
          </p>
        )}
        {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
        <button type="button" onClick={review} disabled={pending || short} className={`${btnPrimary} w-full`}>
          Review message
        </button>
      </div>

      {confirming && finalPrice !== null && (
        <Modal
          title={!result ? "Confirm SMS send" : result.ok ? (result.status === "success" ? "Message sent" : "Processing") : "Send failed"}
          onClose={close}
        >
          {result ? (
            <>
              {result.ok ? (
                <p role="status" className="rounded-xl border border-gray-200 bg-gray-100 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/5">
                  {result.message}
                </p>
              ) : <FormError>{result.error}</FormError>}
              <div className="mt-6 flex justify-end">
                <button type="button" onClick={close} className={btnPrimary}>Done</button>
              </div>
            </>
          ) : (
            <>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-gray-600 dark:text-[#9FB3B7]">Sender</dt><dd className="font-medium">{sender}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-gray-600 dark:text-[#9FB3B7]">Recipients</dt><dd className="font-medium">{parsed.numbers.length} numbers</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-gray-600 dark:text-[#9FB3B7]">SMS pages</dt><dd className="font-medium">{pages} per recipient</dd></div>
                <div className="space-y-1">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">Message</dt>
                  <dd className="whitespace-pre-wrap break-words rounded-xl bg-gray-100 p-3 dark:bg-white/5">{messageText}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 dark:border-white/10">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">You pay</dt><dd className="font-semibold tabular-nums">{formatNaira(finalPrice)}</dd>
                </div>
                {balance !== null && (
                  <div className="flex justify-between gap-4"><dt className="text-gray-600 dark:text-[#9FB3B7]">Balance after</dt><dd className="tabular-nums">{formatNaira(balance - walletPart)}</dd></div>
                )}
              </dl>
              {pending && <p role="status" className="mt-4 text-sm text-gray-600 dark:text-[#9FB3B7]">Sending. Please wait and don&apos;t retry.</p>}
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={close} disabled={pending} className={btnGhost}>Cancel</button>
                <button
                  type="button"
                  disabled={pending}
                  className={btnPrimary}
                  onClick={() => {
                    if (pinRequired) {
                      setPinError(null);
                      setConfirming(false);
                      setPinOpen(true);
                    } else pay();
                  }}
                >
                  {pending ? "Sending..." : `Pay ${formatNaira(finalPrice)}`}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      <PinDialog
        open={pinOpen}
        pending={pending}
        error={pinError}
        onSubmit={(pin) => pay(pin)}
        onCancel={() => {
          setPinOpen(false);
          setConfirming(true);
        }}
      />
    </div>
  );
}
