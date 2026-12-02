"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { previewDiscountEvent, type DiscountEventPreview } from "@/app/dashboard/discount-event-actions";
import { formatNaira } from "@/lib/format";
import type { PromoService } from "@/lib/admin/promotions";

export function DiscountEventPrice({
  service,
  price,
  onChange,
}: {
  service: PromoService;
  price: number | null;
  onChange: (preview: DiscountEventPreview | null) => void;
}) {
  const [preview, setPreview] = useState<DiscountEventPreview | null>(null);
  const [pending, startTransition] = useTransition();
  const request = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const requestId = ++request.current;
    setPreview(null);
    if (price === null) {
      onChangeRef.current(null);
    } else {
      startTransition(async () => {
        try {
          const result = await previewDiscountEvent({ service, price });
          if (request.current !== requestId) return;
          setPreview(result);
          onChangeRef.current(result);
        } catch (error) {
          console.error("[discount-event-preview] Could not load event price", error);
          if (request.current !== requestId) return;
          const failure: DiscountEventPreview = {
            ok: false,
            error: "We couldn't check for an active discount event. Try again before paying.",
          };
          setPreview(failure);
          onChangeRef.current(failure);
        }
      });
    }
    return () => {
      if (request.current === requestId) request.current++;
    };
  }, [price, service]);

  if (!preview) return null;
  return (
    <div className="space-y-1">
      {preview.ok ? (
        <p role="status" className="text-sm text-[#14693A] dark:text-[#4CC38A]">
          Discount event {preview.name}: {formatNaira(preview.discount)} off. You pay {formatNaira(preview.finalPrice)}.
          {pending && <span className="sr-only"> Checking updated event price.</span>}
        </p>
      ) : (
        <p role="alert" className="text-sm text-[#C8432B]">{preview.error}</p>
      )}
      <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">Event discounts apply automatically and don&apos;t stack with promo codes.</p>
    </div>
  );
}
