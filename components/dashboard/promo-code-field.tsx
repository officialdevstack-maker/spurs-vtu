"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { previewPromo, previewPromotionEvent, type PromoPreview } from "@/app/dashboard/promo-actions";
import { inputClass } from "@/components/admin/modal";
import { formatNaira } from "@/lib/format";
import type { PromoService } from "@/lib/admin/promotions";

export function PromoCodeField({
  service,
  price,
  onChange,
}: {
  service: PromoService;
  price: number | null;
  onChange: (code: string | null, finalPrice: number | null, preview: PromoPreview | null) => void;
}) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<PromoPreview | null>(null);
  const [eventPreview, setEventPreview] = useState<Extract<PromoPreview, { source: "event" }> | null>(null);
  const [pending, startTransition] = useTransition();
  const request = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const requestId = ++request.current;
    setPreview(null);
    if (price === null) {
      setEventPreview(null);
      onChangeRef.current(null, null, null);
    } else {
      startTransition(async () => {
        const event = await previewPromotionEvent({ service, price });
        if (request.current !== requestId) return;
        setEventPreview(event);
        setPreview(event);
        onChangeRef.current(null, event?.finalPrice ?? null, event);
      });
    }
    return () => {
      if (request.current === requestId) request.current++;
    };
  }, [price, service]);

  function apply() {
    if (price === null) return;
    startTransition(async () => {
      const result = await previewPromo({ code, service, price });
      setPreview(result);
      if (result.ok) onChange(code.trim(), result.finalPrice, result);
      else onChange(null, eventPreview?.finalPrice ?? null, eventPreview);
    });
  }

  function clear() {
    setCode("");
    setPreview(null);
    onChange(null, eventPreview?.finalPrice ?? null, eventPreview);
  }

  return (
    <div className="space-y-2">
      <label htmlFor={`promo-${service}`} className="block text-sm font-medium">Promo code <span className="font-normal text-gray-600 dark:text-[#9FB3B7]">(optional)</span></label>
      <div className="flex gap-2">
        <input
          id={`promo-${service}`}
          value={code}
          maxLength={40}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            setPreview(eventPreview);
            onChange(null, eventPreview?.finalPrice ?? null, eventPreview);
          }}
          className={`${inputClass(!!preview && !preview.ok)} min-w-0 flex-1`}
          placeholder="Enter code"
        />
        {preview?.ok && preview.source === "code" ? (
          <button type="button" onClick={clear} className="h-12 rounded-xl border border-gray-300 px-4 text-sm font-semibold dark:border-white/15">Remove</button>
        ) : (
          <button type="button" disabled={pending || !code.trim() || price === null} onClick={apply} className="h-12 rounded-xl bg-[#12343B] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#F2B632] dark:text-[#12343B]">
            {pending ? "Checking…" : "Apply"}
          </button>
        )}
      </div>
      {preview && (
        <p role={preview.ok ? "status" : "alert"} className={`text-sm ${preview.ok ? "text-[#14693A] dark:text-[#4CC38A]" : "text-[#C8432B]"}`}>
          {preview.ok
            ? preview.source === "code"
              ? `Promo applied: ${formatNaira(preview.discount)} off. You pay ${formatNaira(preview.finalPrice)}.`
              : `Event ${preview.name}: ${formatNaira(preview.discount)} off. You pay ${formatNaira(preview.finalPrice)}.`
            : preview.error}
        </p>
      )}
    </div>
  );
}
