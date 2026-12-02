"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Tabs } from "@/components/admin/tabs";
import { Field, FormError, Modal, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import { NetworkCheck } from "@/components/dashboard/network-check";
import type { CatalogNetwork, PurchaseResult } from "@/lib/data-purchase";
import { formatNaira } from "@/lib/format";
import { checkNetwork } from "@/lib/network-prefix";
import { PHONE_PATTERN, groupPhone, normalizePhone } from "@/lib/phone";
import { purchaseData } from "@/app/dashboard/data/actions";
import { CashbackToggle } from "@/components/dashboard/cashback-toggle";
import { DiscountEventPrice } from "@/components/dashboard/discount-event-price";
import { PinDialog } from "@/components/dashboard/pin-dialog";
import { PromoCodeField } from "@/components/dashboard/promo-code-field";
import type { DiscountEventPreview } from "@/app/dashboard/discount-event-actions";
import type { PromoPreview } from "@/app/dashboard/promo-actions";

type Errors = { plan?: string; phone?: string };

const card = (selected: boolean) =>
  `cursor-pointer rounded-xl border transition-colors focus-within:ring-2 focus-within:ring-[#12343B] dark:focus-within:ring-[#F2B632] ${
    selected
      ? "border-[#12343B] bg-gray-100 dark:border-[#F2B632] dark:bg-white/10"
      : "border-gray-300 hover:bg-gray-100 dark:border-white/15 dark:hover:bg-white/5"
  }`;

export function DataPurchase({
  networks,
  balance,
  cashback,
  defaultPhone,
  defaultUseCashback,
  confirmPurchases,
  pinRequired,
}: {
  networks: CatalogNetwork[];
  balance: number | null;
  cashback: number;
  defaultPhone?: string;
  defaultUseCashback: boolean;
  confirmPurchases: boolean;
  pinRequired: boolean;
}) {
  const router = useRouter();
  const base = useId();
  const [networkId, setNetworkId] = useState(networks[0]?.id ?? "");
  const [typeId, setTypeId] = useState("");
  const [planId, setPlanId] = useState("");
  const [phone, setPhone] = useState(normalizePhone(defaultPhone ?? ""));
  const [errors, setErrors] = useState<Errors>({});
  const [bypassKey, setBypassKey] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [reference, setReference] = useState("");
  const [result, setResult] = useState<PurchaseResult | null>(null);
  const [pending, setPending] = useState(false);
  const [useCashback, setUseCashback] = useState(defaultUseCashback);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoPreview, setPromoPreview] = useState<PromoPreview | null>(null);
  const [eventPreview, setEventPreview] = useState<DiscountEventPreview | null>(null);

  const network = networks.find((item) => item.id === networkId) ?? networks[0];
  const types = network?.types ?? [];
  const activeType = types.some((type) => type.id === typeId) ? typeId : (types[0]?.id ?? "");
  const plans = network ? network.plans.filter((plan) => plan.typeId === activeType) : [];
  const selected = plans.find((plan) => plan.id === planId) ?? null;
  const typeLabel = types.find((type) => type.id === activeType)?.label ?? "";
  const eventPrice = eventPreview?.ok && eventPreview.basePrice === selected?.price ? eventPreview.finalPrice : null;
  const finalPrice = promoPreview?.ok && promoPreview.basePrice === selected?.price
    ? promoPreview.finalPrice
    : eventPrice ?? selected?.price ?? null;
  const short = finalPrice !== null && balance !== null && finalPrice > balance;
  const walletPart = finalPrice === null ? 0 : Math.max(0, finalPrice - (useCashback ? Math.min(cashback, finalPrice) : 0));
  const shortWithCashback = selected !== null && balance !== null && walletPart > balance;
  const checkKey = `${phone}:${network?.id ?? ""}`;
  const skipCheck = bypassKey === checkKey;
  const mismatch = checkNetwork(phone, network?.id ?? "").status === "mismatch";

  function chooseNetwork(id: string) {
    setNetworkId(id);
    setPlanId("");
    setBypassKey("");
    setErrors((previous) => ({ ...previous, plan: undefined }));
  }

  function chooseType(id: string) {
    setTypeId(id);
    setPlanId("");
  }

  function review() {
    const next: Errors = {};
    if (!selected) next.plan = "Choose a data plan.";
    if (!PHONE_PATTERN.test(phone)) {
      next.phone = "Enter the 11-digit phone number, like 0803 123 4567.";
    } else if (mismatch && !skipCheck) {
      next.phone = `That number doesn't look like a ${network.name} number. Switch network, or tick the box below to continue.`;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const nextReference = crypto.randomUUID();
    setReference(nextReference);
    setResult(null);
    if (confirmPurchases) setConfirming(true);
    else if (pinRequired) {
      setPinError(null);
      setPinOpen(true);
    } else pay(nextReference);
  }

  function pay(referenceOverride?: string, pin?: string) {
    if (pending || !selected) return;
    setPending(true);
    void (async () => {
      try {
        const outcome = await purchaseData({
          planId: selected.id,
          phone,
          reference: referenceOverride ?? reference,
          skipNetworkCheck: skipCheck,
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
        console.error("[data-purchase] Request failed", cause);
        setResult({
          ok: false,
          error: "We couldn't confirm the purchase. Check your history and wallet before trying again.",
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
    if (result) {
      if (result.ok) setPlanId("");
      router.refresh();
    }
  }

  if (!network) return null;

  return (
    <div className="max-w-2xl space-y-8">
      <fieldset>
        <legend className="mb-3 text-sm font-medium">Network</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {networks.map((item) => (
            <label
              key={item.id}
              className={`flex items-center justify-center px-4 py-3 text-sm font-semibold ${card(item.id === network.id)}`}
            >
              <input
                type="radio"
                name={`${base}-network`}
                value={item.id}
                checked={item.id === network.id}
                onChange={() => chooseNetwork(item.id)}
                className="sr-only"
              />
              {item.name}
            </label>
          ))}
        </div>
      </fieldset>

      <section aria-labelledby={`${base}-plans`}>
        <h2 id={`${base}-plans`} className="mb-3 text-sm font-medium">
          Data plan
        </h2>
        <Tabs
          label="Data type"
          tabs={types.map((type) => ({ id: type.id, label: type.label }))}
          value={activeType}
          onChange={chooseType}
          variant="pill"
        >
          <fieldset>
            <legend className="sr-only">
              {network.name} {typeLabel} plans
            </legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {plans.map((plan) => (
                <label key={plan.id} className={`flex flex-col gap-1 p-4 ${card(plan.id === selected?.id)}`}>
                  <input
                    type="radio"
                    name={`${base}-plan`}
                    value={plan.id}
                    checked={plan.id === selected?.id}
                    onChange={() => {
                      setPlanId(plan.id);
                      setErrors((previous) => ({ ...previous, plan: undefined }));
                    }}
                    className="sr-only"
                  />
                  <span className="font-[family-name:var(--font-display)] text-xl font-bold">{plan.size}</span>
                  <span className="text-sm text-gray-600 dark:text-[#9FB3B7]">{plan.validity}</span>
                  <span className="mt-2 font-semibold tabular-nums">{formatNaira(plan.price)}</span>
                  {plan.price < plan.standardPrice && (
                    <span className="text-xs text-gray-600 line-through tabular-nums dark:text-[#9FB3B7]">
                      <span className="sr-only">Standard price </span>
                      {formatNaira(plan.standardPrice)}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        </Tabs>
        {errors.plan && (
          <p role="alert" className="mt-3 text-sm text-[#C8432B]">
            {errors.plan}
          </p>
        )}
      </section>

      <Field id={`${base}-phone`} label="Phone number" hint="The number that receives the data." error={errors.phone}>
        <input
          id={`${base}-phone`}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="0803 123 4567"
          value={groupPhone(phone)}
          onChange={(event) => {
            setPhone(normalizePhone(event.target.value));
            if (errors.phone) setErrors((previous) => ({ ...previous, phone: undefined }));
          }}
          aria-invalid={!!errors.phone}
          aria-describedby={`${base}-phone-note`}
          className={`${inputClass(!!errors.phone)} tabular-nums`}
        />
      </Field>

      <NetworkCheck
        phone={phone}
        networkId={network.id}
        networkName={network.name}
        available={networks}
        bypass={skipCheck}
        onBypass={(next) => setBypassKey(next ? checkKey : "")}
        onSwitch={(id) => {
          chooseNetwork(id);
          setBypassKey("");
        }}
      />

      <DiscountEventPrice service="data" price={selected?.price ?? null} onChange={setEventPreview} />
      <PromoCodeField
        service="data"
        price={selected?.price ?? null}
        onChange={(code, final, preview) => {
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
        {balance !== null && (
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">Wallet balance: {formatNaira(balance)}</p>
        )}
        {finalPrice !== null && <CashbackToggle balance={cashback} price={finalPrice} checked={useCashback} onChange={setUseCashback} />}
        {(useCashback ? shortWithCashback : short) && (
          <p role="alert" className="text-sm text-[#C8432B]">
            Your balance is too low for this plan.{" "}
            <Link href="/fund-wallet" className="font-semibold underline underline-offset-4">
              Fund wallet
            </Link>
          </p>
        )}
        <button type="button" onClick={review} disabled={useCashback ? shortWithCashback : short} className={`${btnPrimary} w-full`}>
          Review purchase
        </button>
      </div>

      {confirming && selected && (
        <Modal
          title={
            !result ? "Confirm purchase" : result.ok ? (result.status === "success" ? "Data sent" : "Processing") : "Purchase failed"
          }
          onClose={close}
        >
          {result ? (
            <>
              {result.ok ? (
                <p
                  role="status"
                  className="rounded-xl border border-gray-200 bg-gray-100 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/5"
                >
                  {result.message}
                </p>
              ) : (
                <FormError>{result.error}</FormError>
              )}
              <div className="mt-6 flex justify-end">
                <button type="button" onClick={close} className={btnPrimary}>
                  Done
                </button>
              </div>
            </>
          ) : (
            <>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">Plan</dt>
                  <dd className="text-right font-medium">
                    {selected.size} {network.name} {typeLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">Validity</dt>
                  <dd className="font-medium">{selected.validity}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">Number</dt>
                  <dd className="font-medium tabular-nums">{groupPhone(phone)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 dark:border-white/10">
                  <dt className="text-gray-600 dark:text-[#9FB3B7]">You pay</dt>
                  <dd className="font-semibold tabular-nums">{formatNaira(finalPrice ?? selected.price)}</dd>
                </div>
                {balance !== null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-600 dark:text-[#9FB3B7]">Balance after</dt>
                    <dd className="tabular-nums">{formatNaira(balance - walletPart)}</dd>
                  </div>
                )}
              </dl>
              {pending && (
                <p role="status" className="mt-4 flex items-center gap-2 text-sm text-gray-600 dark:text-[#9FB3B7]">
                  <span
                    aria-hidden="true"
                    className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
                  />
                  Purchase is processing. Please wait and don&apos;t retry.
                </p>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={close} disabled={pending} className={btnGhost}>
                  Cancel
                </button>
                <button type="button" onClick={() => {
                  if (pinRequired) {
                    setPinError(null);
                    setConfirming(false);
                    setPinOpen(true);
                  } else pay();
                }} disabled={pending} className={btnPrimary}>
                  {pending ? "Buying…" : `Pay ${formatNaira(finalPrice ?? selected.price)}`}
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
        onSubmit={(pin) => {
          setConfirming(false);
          pay(undefined, pin);
        }}
        onCancel={() => {
          setPinOpen(false);
          setConfirming(confirmPurchases);
        }}
      />
    </div>
  );
}
