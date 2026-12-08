"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Sheet, btnDanger, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import { PROMO_SERVICES, type Promo, type PromoKind, type PromoService } from "@/lib/admin/promotions";
import { promotionAudienceLabel, type PromotionAudience, type PromotionEvent } from "@/lib/admin/promotion-events";
import { discountStatus, type Discount, type DiscountMode, type DiscountStatus } from "@/lib/admin/discounts";
import { formatNaira, formatWhen } from "@/lib/format";
import { createPromo, removePromo, setPromoActive, updatePromo } from "./code-actions";
import {
  createPromotionEvent,
  removePromotionEvent,
  setPromotionEventActive,
  updatePromotionEvent,
} from "./event-actions";

type ActionResult = { ok: true } | { ok: false; error: string };

type Draft = {
  mode: DiscountMode;
  code: string;
  name: string;
  description: string;
  kind: PromoKind;
  value: string;
  maxDiscount: string;
  minSpend: string;
  totalLimit: string;
  perCustomerLimit: string;
  audience: PromotionAudience;
  services: PromoService[];
  startsAt: string;
  expiresAt: string;
  active: boolean;
};

const EMPTY: Draft = {
  mode: "code",
  code: "",
  name: "",
  description: "",
  kind: "percent",
  value: "",
  maxDiscount: "",
  minSpend: "0",
  totalLimit: "",
  perCustomerLimit: "1",
  audience: "all",
  services: [],
  startsAt: "",
  expiresAt: "",
  active: true,
};

const MODES: { id: DiscountMode; label: string; hint: string }[] = [
  { id: "code", label: "Promo code", hint: "The customer enters a code at checkout." },
  { id: "automatic", label: "Automatic discount", hint: "Applied to eligible customers. No code needed." },
];

const RANK: Record<DiscountStatus, number> = { Live: 0, Scheduled: 1, Off: 2, "Used up": 3, Ended: 4 };

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const optionalNumber = (value: string) => (value.trim() === "" ? null : Number(value));
const iso = (value: string) => (value ? new Date(value).toISOString() : null);

function toDraft(discount: Discount): Draft {
  if (discount.mode === "code") {
    const promo: Promo = discount.promo;
    return {
      ...EMPTY,
      mode: "code",
      code: promo.code,
      description: promo.description,
      kind: promo.kind,
      value: String(promo.value),
      maxDiscount: promo.maxDiscount === null ? "" : String(promo.maxDiscount),
      minSpend: String(promo.minSpend),
      totalLimit: promo.totalLimit === null ? "" : String(promo.totalLimit),
      perCustomerLimit: String(promo.perCustomerLimit),
      services: promo.services,
      startsAt: toLocal(promo.startsAt),
      expiresAt: toLocal(promo.expiresAt),
      active: promo.active,
    };
  }

  const event: PromotionEvent = discount.event;
  return {
    ...EMPTY,
    mode: "automatic",
    name: event.name,
    description: event.description,
    kind: event.kind,
    value: String(event.value),
    maxDiscount: event.maxDiscount === null ? "" : String(event.maxDiscount),
    audience: event.audience,
    services: event.services,
    startsAt: toLocal(event.startsAt),
    expiresAt: toLocal(event.expiresAt),
    active: event.active,
  };
}

const toCodeInput = (draft: Draft) => ({
  code: draft.code,
  description: draft.description,
  kind: draft.kind,
  value: Number(draft.value),
  maxDiscount: optionalNumber(draft.maxDiscount),
  minSpend: Number(draft.minSpend || 0),
  services: draft.services,
  totalLimit: optionalNumber(draft.totalLimit),
  perCustomerLimit: Number(draft.perCustomerLimit || 1),
  startsAt: iso(draft.startsAt),
  expiresAt: iso(draft.expiresAt),
  active: draft.active,
});

const toEventInput = (draft: Draft) => ({
  name: draft.name,
  description: draft.description,
  kind: draft.kind,
  value: Number(draft.value),
  maxDiscount: optionalNumber(draft.maxDiscount),
  audience: draft.audience,
  services: draft.services,
  startsAt: iso(draft.startsAt),
  expiresAt: iso(draft.expiresAt),
  active: draft.active,
});

function view(discount: Discount) {
  if (discount.mode === "code") {
    const promo = discount.promo;
    return {
      key: `code:${promo.id}`,
      title: promo.code,
      description: promo.description,
      kind: promo.kind,
      value: promo.value,
      maxDiscount: promo.maxDiscount,
      services: promo.services,
      startsAt: promo.startsAt,
      expiresAt: promo.expiresAt,
      active: promo.active,
      used: promo.used,
      limit: promo.totalLimit,
      who: promo.minSpend > 0 ? `Anyone with the code, from ${formatNaira(promo.minSpend)}` : "Anyone with the code",
    };
  }

  const event = discount.event;
  return {
    key: `automatic:${event.id}`,
    title: event.name,
    description: event.description,
    kind: event.kind,
    value: event.value,
    maxDiscount: event.maxDiscount,
    services: event.services,
    startsAt: event.startsAt,
    expiresAt: event.expiresAt,
    active: event.active,
    used: event.used,
    limit: null as number | null,
    who: promotionAudienceLabel(event.audience),
  };
}

function Field({
  label,
  children,
  hint,
  wide,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">{hint}</span>}
    </label>
  );
}

export function DiscountsManager({
  promos,
  events,
  canManage,
}: {
  promos: Promo[];
  events: PromotionEvent[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | DiscountMode>("all");
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState<Discount | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const all: Discount[] = [
    ...promos.map((promo) => ({ mode: "code" as const, promo })),
    ...events.map((event) => ({ mode: "automatic" as const, event })),
  ];
  const rows = all
    .map((discount) => {
      const item = view(discount);
      return { discount, item, status: discountStatus(item) };
    })
    .filter((row) => filter === "all" || row.discount.mode === filter)
    .sort((a, b) => RANK[a.status] - RANK[b.status]);

  function run(action: () => Promise<ActionResult>, done: () => void) {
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

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setEditing((current) => (current ? { ...current, draft: { ...current.draft, [key]: value } } : current));

  const close = () => {
    if (pending) return;
    setEditing(null);
    setDeleting(null);
    setError("");
  };

  function save() {
    if (!editing) return;
    const { id, draft } = editing;
    run(() => {
      if (draft.mode === "code") {
        return id ? updatePromo(id, toCodeInput(draft)) : createPromo(toCodeInput(draft));
      }
      return id ? updatePromotionEvent(id, toEventInput(draft)) : createPromotionEvent(toEventInput(draft));
    }, () => setEditing(null));
  }

  const toggle = (discount: Discount) =>
    run(
      () =>
        discount.mode === "code"
          ? setPromoActive(discount.promo.id, !discount.promo.active)
          : setPromotionEventActive(discount.event.id, !discount.event.active),
      () => undefined,
    );

  const filters: { id: "all" | DiscountMode; label: string; count: number }[] = [
    { id: "all", label: "All", count: all.length },
    { id: "code", label: "Codes", count: promos.length },
    { id: "automatic", label: "Automatic", count: events.length },
  ];

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter discounts">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`h-9 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632] ${
                filter === item.id
                  ? "border-[#12343B] bg-[#12343B] text-white dark:border-[#F2B632] dark:bg-[#F2B632] dark:text-[#12343B]"
                  : "border-gray-300 hover:bg-gray-50 dark:border-white/15 dark:hover:bg-white/5"
              }`}
            >
              {item.label} <span className="tabular-nums opacity-70">{item.count}</span>
            </button>
          ))}
        </div>
        {canManage && (
          <button
            type="button"
            className={`${btnPrimary} w-full sm:w-auto`}
            onClick={() => setEditing({ id: null, draft: { ...EMPTY, mode: filter === "automatic" ? "automatic" : "code" } })}
          >
            New discount
          </button>
        )}
      </div>

      {error && !editing && !deleting && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-600 dark:text-[#9FB3B7]">No discounts here yet.</p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-white/10">
            {rows.map(({ discount, item, status }) => (
              <article key={item.key} className="space-y-3 p-4 sm:p-5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className={`min-w-0 break-words font-semibold ${discount.mode === "code" ? "break-all font-mono" : ""}`}>
                    {item.title}
                  </p>
                  <span className="rounded-full border border-gray-300 px-2 py-0.5 text-xs font-medium dark:border-white/15">
                    {discount.mode === "code" ? "Code" : "Automatic"}
                  </span>
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium dark:bg-white/10">{status}</span>
                </div>
                {item.description && (
                  <p className="break-words text-xs text-gray-600 dark:text-[#9FB3B7]">{item.description}</p>
                )}

                <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-3">
                  <div className="min-w-0">
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Offer</dt>
                    <dd className="mt-0.5 break-words">
                      {item.kind === "percent" ? `${item.value}% off` : `${formatNaira(item.value)} off`}
                      {item.maxDiscount !== null && item.kind === "percent"
                        ? `, up to ${formatNaira(item.maxDiscount)}`
                        : ""}
                    </dd>
                    <dd className="mt-1 break-words text-xs text-gray-600 dark:text-[#9FB3B7]">
                      {item.services.length ? item.services.join(", ") : "All services"}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Who gets it</dt>
                    <dd className="mt-0.5 break-words">{item.who}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Runs</dt>
                    <dd className="mt-0.5 text-xs">
                      {item.startsAt ? `From ${formatWhen(item.startsAt)}` : "Starts now"}
                      <br />
                      {item.expiresAt ? `Until ${formatWhen(item.expiresAt)}` : "No end date"}
                    </dd>
                    <dd className="mt-1 text-xs tabular-nums text-gray-600 dark:text-[#9FB3B7]">
                      Used {item.used}
                      {item.limit !== null && ` of ${item.limit}`}
                    </dd>
                  </div>
                </dl>

                {canManage && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-3 dark:border-white/10">
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() =>
                        setEditing({
                          id: discount.mode === "code" ? discount.promo.id : discount.event.id,
                          draft: toDraft(discount),
                        })
                      }
                    >
                      Edit
                    </button>
                    <button type="button" className={btnGhost} disabled={pending} onClick={() => toggle(discount)}>
                      {item.active ? "Turn off" : "Turn on"}
                    </button>
                    <button type="button" className={btnDanger} disabled={pending} onClick={() => setDeleting(discount)}>
                      Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {editing && (
        <Sheet title={editing.id ? "Edit discount" : "New discount"} onClose={close}>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-sm font-medium">How customers get it</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {MODES.map((mode) => (
                  <label
                    key={mode.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
                      editing.draft.mode === mode.id
                        ? "border-[#12343B] dark:border-[#F2B632]"
                        : "border-gray-200 dark:border-white/10"
                    } ${editing.id ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <input
                      type="radio"
                      name="discount-mode"
                      className="mt-0.5"
                      checked={editing.draft.mode === mode.id}
                      disabled={editing.id !== null}
                      onChange={() => set("mode", mode.id)}
                    />
                    <span>
                      <span className="block font-medium">{mode.label}</span>
                      <span className="block text-xs text-gray-600 dark:text-[#9FB3B7]">{mode.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {editing.id && (
                <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">
                  The type can&apos;t change after creating, because usage is tracked separately for each.
                </p>
              )}
            </fieldset>

            {editing.draft.mode === "code" ? (
              <Field label="Code" hint="4 to 20 letters or numbers.">
                <input
                  className={inputClass()}
                  value={editing.draft.code}
                  maxLength={20}
                  onChange={(event) => set("code", event.target.value.toUpperCase())}
                />
              </Field>
            ) : (
              <Field label="Name">
                <input
                  className={inputClass()}
                  value={editing.draft.name}
                  maxLength={80}
                  onChange={(event) => set("name", event.target.value)}
                />
              </Field>
            )}
            <Field label="Description" hint="Optional.">
              <input
                className={inputClass()}
                value={editing.draft.description}
                maxLength={160}
                onChange={(event) => set("description", event.target.value)}
              />
            </Field>

            <Field label="Discount type">
              <select
                className={inputClass()}
                value={editing.draft.kind}
                onChange={(event) => set("kind", event.target.value as PromoKind)}
              >
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount off</option>
              </select>
            </Field>
            <Field label={editing.draft.kind === "percent" ? "Percent" : "Amount (₦)"}>
              <input
                className={inputClass()}
                inputMode="decimal"
                value={editing.draft.value}
                onChange={(event) => set("value", event.target.value)}
              />
            </Field>
            <Field label="Discount cap (₦)" hint="Optional, for percentage discounts.">
              <input
                className={inputClass()}
                inputMode="decimal"
                value={editing.draft.maxDiscount}
                onChange={(event) => set("maxDiscount", event.target.value)}
              />
            </Field>

            {editing.draft.mode === "code" ? (
              <>
                <Field label="Minimum spend (₦)">
                  <input
                    className={inputClass()}
                    inputMode="decimal"
                    value={editing.draft.minSpend}
                    onChange={(event) => set("minSpend", event.target.value)}
                  />
                </Field>
                <Field label="Total uses" hint="Empty means no limit.">
                  <input
                    className={inputClass()}
                    inputMode="numeric"
                    value={editing.draft.totalLimit}
                    onChange={(event) => set("totalLimit", event.target.value)}
                  />
                </Field>
                <Field label="Uses per customer">
                  <input
                    className={inputClass()}
                    inputMode="numeric"
                    value={editing.draft.perCustomerLimit}
                    onChange={(event) => set("perCustomerLimit", event.target.value)}
                  />
                </Field>
              </>
            ) : (
              <Field label="Who can get it">
                <select
                  className={inputClass()}
                  value={editing.draft.audience}
                  onChange={(event) => set("audience", event.target.value as PromotionAudience)}
                >
                  <option value="all">Everyone</option>
                  <option value="new">New customers (no successful purchases)</option>
                  <option value="returning">Returning customers</option>
                </select>
              </Field>
            )}

            <Field label="Starts" hint="Leave empty to start immediately.">
              <input
                type="datetime-local"
                className={inputClass()}
                value={editing.draft.startsAt}
                onChange={(event) => set("startsAt", event.target.value)}
              />
            </Field>
            <Field label="Ends" hint="Leave empty for no end date.">
              <input
                type="datetime-local"
                className={inputClass()}
                value={editing.draft.expiresAt}
                onChange={(event) => set("expiresAt", event.target.value)}
              />
            </Field>

            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-sm font-medium">
                Works on{" "}
                <span className="font-normal text-gray-600 dark:text-[#9FB3B7]">
                  (none ticked means every service)
                </span>
              </legend>
              <div className="flex flex-wrap gap-4">
                {PROMO_SERVICES.map((service) => (
                  <label key={service.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editing.draft.services.includes(service.id)}
                      onChange={(event) =>
                        set(
                          "services",
                          event.target.checked
                            ? [...editing.draft.services, service.id]
                            : editing.draft.services.filter((item) => item !== service.id),
                        )
                      }
                    />
                    {service.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={editing.draft.active}
              onChange={(event) => set("active", event.target.checked)}
            />
            Discount is on
          </label>
          {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={close}>
              Cancel
            </button>
            <button type="button" className={btnPrimary} disabled={pending} onClick={save}>
              {pending ? "Saving..." : "Save discount"}
            </button>
          </div>
        </Sheet>
      )}

      {deleting && (
        <Sheet title="Delete discount?" onClose={close}>
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
            Delete {deleting.mode === "code" ? deleting.promo.code : deleting.event.name}? A discount that has been used
            can&apos;t be deleted. Turn it off instead.
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={btnDanger}
              disabled={pending}
              onClick={() =>
                run(
                  () =>
                    deleting.mode === "code"
                      ? removePromo(deleting.promo.id)
                      : removePromotionEvent(deleting.event.id),
                  () => setDeleting(null),
                )
              }
            >
              {pending ? "Deleting..." : "Delete"}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
