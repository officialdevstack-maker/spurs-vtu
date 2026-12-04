"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Tabs, type TabItem } from "@/components/admin/tabs";
import { btnDanger, btnGhost, btnPrimary } from "@/components/admin/modal";
import type {
  FundingPromotion,
  FundingPromotionInput,
  FundingPromotionSettings,
  FundingPromoStacking,
} from "@/lib/admin/funding-promotions";
import { formatNaira, formatWhen } from "@/lib/format";
import {
  deleteFundingPromo,
  saveFundingPromo,
  saveFundingPromoStacking,
  setFundingPromoActive,
  type FundingPromoActionResult,
} from "@/app/admin/settings/funding-promo-actions";

type Draft = {
  name: string;
  mode: "code" | "automatic";
  code: string;
  rewardType: "fixed" | "percent";
  rewardValue: string;
  minDeposit: string;
  maxReward: string;
  totalLimit: string;
  perCustomerLimit: string;
  startsAt: string;
  expiresAt: string;
  active: boolean;
};

const EMPTY: Draft = {
  name: "",
  mode: "code",
  code: "",
  rewardType: "percent",
  rewardValue: "",
  minDeposit: "0",
  maxReward: "",
  totalLimit: "",
  perCustomerLimit: "1",
  startsAt: "",
  expiresAt: "",
  active: true,
};

const inputClass =
  "h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function toDraft(promo: FundingPromotion): Draft {
  return {
    name: promo.name,
    mode: promo.mode,
    code: promo.code ?? "",
    rewardType: promo.rewardType,
    rewardValue: String(promo.rewardValue),
    minDeposit: String(promo.minDeposit),
    maxReward: promo.maxReward === null ? "" : String(promo.maxReward),
    totalLimit: promo.totalLimit === null ? "" : String(promo.totalLimit),
    perCustomerLimit: String(promo.perCustomerLimit),
    startsAt: toLocal(promo.startsAt),
    expiresAt: toLocal(promo.expiresAt),
    active: promo.active,
  };
}

function toInput(draft: Draft): FundingPromotionInput {
  return {
    name: draft.name,
    mode: draft.mode,
    code: draft.mode === "code" ? draft.code.toUpperCase() : null,
    rewardType: draft.rewardType,
    rewardValue: Number(draft.rewardValue),
    minDeposit: Number(draft.minDeposit),
    maxReward: draft.rewardType === "percent" && draft.maxReward.trim() ? Number(draft.maxReward) : null,
    totalLimit: draft.totalLimit.trim() ? Number(draft.totalLimit) : null,
    perCustomerLimit: Number(draft.perCustomerLimit),
    startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
    expiresAt: draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
    active: draft.active,
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

function status(promo: FundingPromotion) {
  if (!promo.active) return "Off";
  if (promo.startsAt && new Date(promo.startsAt).getTime() > Date.now()) return "Scheduled";
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) return "Ended";
  return "Live";
}

export function FundingPromotionsManager({
  promotions,
  settings,
}: {
  promotions: FundingPromotion[];
  settings: FundingPromotionSettings;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [stacking, setStacking] = useState<FundingPromoStacking>(settings.stackingMode);
  const [savedStacking, setSavedStacking] = useState(settings.stackingMode);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<FundingPromoActionResult>, done: () => void = () => {}) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        done();
        router.refresh();
      } catch {
        setError("Could not complete that. Please try again.");
      }
    });
  }

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setEditing((current) => current ? { ...current, draft: { ...current.draft, [key]: value } } : current);

  function submit() {
    if (!editing) return;
    let input: FundingPromotionInput;
    try {
      input = toInput(editing.draft);
    } catch {
      setError("Check the promotion dates and try again.");
      return;
    }
    run(() => saveFundingPromo(editing.id, input), () => setEditing(null));
  }

  const tabs: TabItem[] = [
    { id: "exclusive", label: "Exclusive" },
    { id: "stack", label: "Stack all eligible rewards" },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Reward stacking</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
            Exclusive uses an activated code first, otherwise the best automatic reward. Stack applies the code and every eligible automatic reward.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            label="Funding reward stacking"
            tabs={tabs}
            value={stacking}
            onChange={(value) => setStacking(value as FundingPromoStacking)}
            variant="pill"
          >
            <span className="sr-only">Choose how multiple funding rewards are combined.</span>
          </Tabs>
          <button
            type="button"
            className={btnPrimary}
            disabled={pending || stacking === savedStacking}
            onClick={() => run(() => saveFundingPromoStacking(stacking), () => setSavedStacking(stacking))}
          >
            Save stacking
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Funding promotions</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
              Reward customers after confirmed deposits. Percentage rewards use the amount credited after fees.
            </p>
          </div>
          <button type="button" className={`${btnPrimary} w-full sm:w-auto`} onClick={() => setEditing({ id: null, draft: EMPTY })}>
            Add promotion
          </button>
        </div>

        {error && !editing && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}

        {editing && (
          <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-white/10 dark:bg-white/5 sm:p-6">
            <h3 className="font-semibold">{editing.id ? "Edit funding promotion" : "New funding promotion"}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <input className={inputClass} maxLength={80} value={editing.draft.name} onChange={(e) => update("name", e.target.value)} />
              </Field>
              <Field label="Promotion type">
                <select className={inputClass} value={editing.draft.mode} onChange={(e) => update("mode", e.target.value as Draft["mode"])}>
                  <option value="code">Code required</option>
                  <option value="automatic">Automatic</option>
                </select>
              </Field>
              {editing.draft.mode === "code" && (
                <Field label="Code">
                  <input className={inputClass} autoComplete="off" maxLength={20} value={editing.draft.code} onChange={(e) => update("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
                </Field>
              )}
              <Field label="Reward type">
                <select
                  className={inputClass}
                  value={editing.draft.rewardType}
                  onChange={(e) => {
                    const rewardType = e.target.value as Draft["rewardType"];
                    setEditing((current) => current ? {
                      ...current,
                      draft: { ...current.draft, rewardType, maxReward: rewardType === "fixed" ? "" : current.draft.maxReward },
                    } : current);
                  }}
                >
                  <option value="percent">Percentage of net deposit</option>
                  <option value="fixed">Fixed amount</option>
                </select>
              </Field>
              <Field label={editing.draft.rewardType === "percent" ? "Reward percentage" : "Reward amount (₦)"}>
                <input className={inputClass} type="number" min="0.01" step="0.01" value={editing.draft.rewardValue} onChange={(e) => update("rewardValue", e.target.value)} />
              </Field>
              {editing.draft.rewardType === "percent" && (
                <Field label="Maximum reward (₦, optional)">
                  <input className={inputClass} type="number" min="0.01" step="0.01" value={editing.draft.maxReward} onChange={(e) => update("maxReward", e.target.value)} />
                </Field>
              )}
              <Field label="Minimum net deposit (₦)">
                <input className={inputClass} type="number" min="0" step="0.01" value={editing.draft.minDeposit} onChange={(e) => update("minDeposit", e.target.value)} />
              </Field>
              <Field label="Total reward limit (optional)">
                <input className={inputClass} type="number" min="1" step="1" value={editing.draft.totalLimit} onChange={(e) => update("totalLimit", e.target.value)} />
              </Field>
              <Field label="Limit per customer">
                <input className={inputClass} type="number" min="1" step="1" value={editing.draft.perCustomerLimit} onChange={(e) => update("perCustomerLimit", e.target.value)} />
              </Field>
              <Field label="Starts at (optional)">
                <input className={inputClass} type="datetime-local" value={editing.draft.startsAt} onChange={(e) => update("startsAt", e.target.value)} />
              </Field>
              <Field label="Expires at (optional)">
                <input className={inputClass} type="datetime-local" value={editing.draft.expiresAt} onChange={(e) => update("expiresAt", e.target.value)} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.draft.active} onChange={(e) => update("active", e.target.checked)} />
              Promotion is active
            </label>
            {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4 dark:border-white/10">
              <button type="button" className={btnGhost} disabled={pending} onClick={() => { setEditing(null); setError(""); }}>Cancel</button>
              <button type="button" className={btnPrimary} disabled={pending} onClick={submit}>{pending ? "Saving…" : "Save promotion"}</button>
            </div>
          </section>
        )}

        {promotions.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 p-6 text-sm text-gray-600 dark:border-white/10 dark:text-[#9FB3B7]">
            No funding promotions yet.
          </div>
        ) : (
          <div className="grid gap-3">
            {promotions.map((promo) => (
              <article key={promo.id} className="min-w-0 space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-white/5 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">{promo.name}</h3>
                    <p className="mt-1 break-words text-sm text-gray-600 dark:text-[#9FB3B7]">
                      {promo.mode === "code" ? `Code: ${promo.code}` : "Automatic"}
                      {" · "}
                      {promo.rewardType === "percent" ? `${promo.rewardValue}% of net deposit` : formatNaira(promo.rewardValue)}
                      {promo.maxReward !== null && ` · up to ${formatNaira(promo.maxReward)}`}
                    </p>
                  </div>
                  <span className="w-fit rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium dark:bg-white/10">{status(promo)}</span>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div><dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Minimum deposit</dt><dd className="mt-0.5">{formatNaira(promo.minDeposit)}</dd></div>
                  <div><dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Uses / limit</dt><dd className="mt-0.5 tabular-nums">{promo.used} / {promo.totalLimit ?? "Unlimited"}</dd></div>
                  <div><dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Per customer</dt><dd className="mt-0.5">{promo.perCustomerLimit}</dd></div>
                  <div>
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Schedule</dt>
                    <dd className="mt-0.5 text-xs">
                      {promo.startsAt ? `From ${formatWhen(promo.startsAt)}` : "Starts now"}
                      {" · "}
                      {promo.expiresAt ? `Until ${formatWhen(promo.expiresAt)}` : "No expiry"}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-3 dark:border-white/10">
                  {confirmDelete === promo.id ? (
                    <>
                      <span className="mr-auto self-center text-sm text-[#C8432B]">Delete this promotion?</span>
                      <button type="button" className={btnGhost} onClick={() => setConfirmDelete(null)}>Cancel</button>
                      <button type="button" className={btnDanger} disabled={pending} onClick={() => run(() => deleteFundingPromo(promo.id), () => setConfirmDelete(null))}>Delete</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={btnGhost} disabled={pending} onClick={() => setEditing({ id: promo.id, draft: toDraft(promo) })}>Edit</button>
                      <button type="button" className={btnGhost} disabled={pending} onClick={() => run(() => setFundingPromoActive(promo.id, !promo.active))}>
                        {promo.active ? "Turn off" : "Turn on"}
                      </button>
                      <button type="button" className={btnDanger} disabled={pending} onClick={() => setConfirmDelete(promo.id)}>Delete</button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
