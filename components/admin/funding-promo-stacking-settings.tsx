"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Tabs, type TabItem } from "@/components/admin/tabs";
import { btnPrimary } from "@/components/admin/modal";
import type { FundingPromotionSettings, FundingPromoStacking } from "@/lib/admin/funding-promotions";
import {
  saveFundingPromoStacking,
  type FundingPromoActionResult,
} from "@/app/admin/settings/funding-promo-actions";

export function FundingPromoStackingSettings({ settings }: { settings: FundingPromotionSettings }) {
  const router = useRouter();
  const [stacking, setStacking] = useState<FundingPromoStacking>(settings.stackingMode);
  const [savedStacking, setSavedStacking] = useState(settings.stackingMode);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const tabs: TabItem[] = [
    { id: "exclusive", label: "Exclusive" },
    { id: "stack", label: "Stack all eligible rewards" },
  ];

  function save() {
    setError("");
    startTransition(async () => {
      try {
        const result: FundingPromoActionResult = await saveFundingPromoStacking(stacking);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setSavedStacking(stacking);
        router.refresh();
      } catch {
        setError("Could not save that setting. Please try again.");
      }
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Funding reward stacking</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Choose how an activated code and automatic funding rewards combine.
        </p>
      </div>
      <Tabs
        label="Funding reward stacking"
        tabs={tabs}
        value={stacking}
        onChange={(value) => setStacking(value as FundingPromoStacking)}
        variant="pill"
      >
        <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
          {stacking === "exclusive"
            ? "An activated code takes priority; without an eligible code, the customer receives the best eligible automatic reward."
            : "Apply the activated code and every eligible automatic reward."}
        </p>
      </Tabs>
      {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
      <button
        type="button"
        className={btnPrimary}
        disabled={pending || stacking === savedStacking}
        onClick={save}
      >
        {pending ? "Saving…" : "Save stacking"}
      </button>
    </section>
  );
}
