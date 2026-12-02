"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Modal, btnDanger, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import { PROMO_SERVICES, type PromoKind, type PromoService } from "@/lib/admin/promotions";
import {
  promotionAudienceLabel,
  type PromotionAudience,
  type PromotionEvent,
} from "@/lib/admin/promotion-events";
import { formatNaira, formatWhen } from "@/lib/format";
import {
  createPromotionEvent,
  removePromotionEvent,
  setPromotionEventActive,
  updatePromotionEvent,
  type PromotionEventActionResult,
} from "./events-actions";

type Draft = {
  name: string;
  description: string;
  kind: PromoKind;
  value: string;
  maxDiscount: string;
  audience: PromotionAudience;
  services: PromoService[];
  startsAt: string;
  expiresAt: string;
  active: boolean;
};

const EMPTY: Draft = {
  name: "",
  description: "",
  kind: "percent",
  value: "",
  maxDiscount: "",
  audience: "all",
  services: [],
  startsAt: "",
  expiresAt: "",
  active: true,
};

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const optionalNumber = (value: string) => value.trim() === "" ? null : Number(value);
const toDraft = (event: PromotionEvent): Draft => ({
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
});
const toInput = (draft: Draft) => ({
  ...draft,
  value: Number(draft.value),
  maxDiscount: optionalNumber(draft.maxDiscount),
  startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
  expiresAt: draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
});

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-600 dark:text-[#9FB3B7]">{hint}</span>}
    </label>
  );
}

function eventStatus(event: PromotionEvent): string {
  if (!event.active) return "Off";
  const now = Date.now();
  if (event.startsAt && new Date(event.startsAt).getTime() > now) return "Scheduled";
  if (event.expiresAt && new Date(event.expiresAt).getTime() <= now) return "Ended";
  return "Live";
}

export function PromotionEventsManager({
  events,
  canManage,
}: {
  events: PromotionEvent[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState<PromotionEvent | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<PromotionEventActionResult>, done: () => void) {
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
    setEditing((current) => current ? { ...current, draft: { ...current.draft, [key]: value } } : current);
  const close = () => {
    if (pending) return;
    setEditing(null);
    setDeleting(null);
    setError("");
  };

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Promotional events</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-[#9FB3B7]">
            Automatic discounts for selected customers and services. Events use the best matching offer and don&apos;t stack with promo codes.
          </p>
        </div>
        {canManage && (
          <button type="button" className={`${btnPrimary} w-full shrink-0 sm:w-auto`} onClick={() => setEditing({ id: null, draft: EMPTY })}>
            New event
          </button>
        )}
      </div>
      {error && !editing && !deleting && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5">
        {events.length === 0 ? (
          <p className="p-6 text-sm text-gray-600 dark:text-[#9FB3B7]">No promotional events yet.</p>
        ) : (
          <>
          <div className="divide-y divide-gray-200 xl:hidden dark:divide-white/10">
            {events.map((event) => (
              <article key={event.id} className="space-y-3 p-4">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{event.name}</p>
                    {event.description && <p className="mt-1 break-words text-xs text-gray-600 dark:text-[#9FB3B7]">{event.description}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium dark:bg-white/10">
                    {eventStatus(event)}
                  </span>
                </div>
                <dl className="grid min-w-0 grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Offer</dt>
                    <dd className="mt-0.5 break-words">
                      {event.kind === "percent" ? `${event.value}% off` : `${formatNaira(event.value)} off`}
                      {event.maxDiscount !== null && event.kind === "percent" && ` · up to ${formatNaira(event.maxDiscount)}`}
                    </dd>
                    <dd className="mt-1 break-words text-xs text-gray-600 dark:text-[#9FB3B7]">
                      {event.services.length ? event.services.join(", ") : "All services"}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Audience</dt>
                    <dd className="mt-0.5 break-words">{promotionAudienceLabel(event.audience)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Schedule</dt>
                    <dd className="mt-0.5 text-xs">
                      {event.startsAt ? `From ${formatWhen(event.startsAt)}` : "Starts now"}
                      {" · "}
                      {event.expiresAt ? `Until ${formatWhen(event.expiresAt)}` : "No end date"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-600 dark:text-[#9FB3B7]">Used</dt>
                    <dd className="mt-0.5 tabular-nums">{event.used}</dd>
                  </div>
                </dl>
                {canManage && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-3 dark:border-white/10">
                    <button type="button" className={btnGhost} onClick={() => setEditing({ id: event.id, draft: toDraft(event) })}>Edit</button>
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={pending}
                      onClick={() => run(() => setPromotionEventActive(event.id, !event.active), () => undefined)}
                    >
                      {event.active ? "Turn off" : "Turn on"}
                    </button>
                    <button type="button" className={btnDanger} onClick={() => setDeleting(event)}>Delete</button>
                  </div>
                )}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-100 text-xs uppercase tracking-wide text-gray-600 dark:bg-white/5 dark:text-[#9FB3B7]">
                <tr>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Offer</th>
                  <th className="px-5 py-3">Audience</th>
                  <th className="px-5 py-3">Schedule</th>
                  <th className="px-5 py-3">Used</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {events.map((event) => (
                  <tr key={event.id} className="align-top">
                    <td className="px-5 py-3">
                      <p className="font-semibold">{event.name}</p>
                      {event.description && <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">{event.description}</p>}
                    </td>
                    <td className="px-5 py-3">
                      {event.kind === "percent" ? `${event.value}% off` : `${formatNaira(event.value)} off`}
                      {event.maxDiscount !== null && event.kind === "percent" && ` · up to ${formatNaira(event.maxDiscount)}`}
                      <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">
                        {event.services.length ? event.services.join(", ") : "All services"}
                      </p>
                    </td>
                    <td className="px-5 py-3">{promotionAudienceLabel(event.audience)}</td>
                    <td className="px-5 py-3 text-xs">
                      {event.startsAt ? `From ${formatWhen(event.startsAt)}` : "Starts now"}
                      <br />
                      {event.expiresAt ? `Until ${formatWhen(event.expiresAt)}` : "No end date"}
                    </td>
                    <td className="px-5 py-3 tabular-nums">{event.used}</td>
                    <td className="px-5 py-3">{eventStatus(event)}</td>
                    <td className="px-5 py-3">
                      {canManage && (
                        <div className="flex flex-wrap justify-end gap-2">
                          <button type="button" className={btnGhost} onClick={() => setEditing({ id: event.id, draft: toDraft(event) })}>Edit</button>
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={pending}
                            onClick={() => run(() => setPromotionEventActive(event.id, !event.active), () => undefined)}
                          >
                            {event.active ? "Turn off" : "Turn on"}
                          </button>
                          <button type="button" className={btnDanger} onClick={() => setDeleting(event)}>Delete</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {editing && (
        <Modal title={editing.id ? "Edit promotional event" : "New promotional event"} onClose={close}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event name"><input className={inputClass()} value={editing.draft.name} onChange={(e) => set("name", e.target.value)} maxLength={80} /></Field>
            <Field label="Description" hint="Optional."><input className={inputClass()} value={editing.draft.description} onChange={(e) => set("description", e.target.value)} maxLength={160} /></Field>
            <Field label="Discount type">
              <select className={inputClass()} value={editing.draft.kind} onChange={(e) => set("kind", e.target.value as PromoKind)}>
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount off</option>
              </select>
            </Field>
            <Field label={editing.draft.kind === "percent" ? "Percent" : "Amount (₦)"}>
              <input className={inputClass()} inputMode="decimal" value={editing.draft.value} onChange={(e) => set("value", e.target.value)} />
            </Field>
            <Field label="Discount cap (₦)" hint="Optional, for percentage discounts.">
              <input className={inputClass()} inputMode="decimal" value={editing.draft.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} />
            </Field>
            <Field label="Who can get it">
              <select className={inputClass()} value={editing.draft.audience} onChange={(e) => set("audience", e.target.value as PromotionAudience)}>
                <option value="all">Everyone</option>
                <option value="new">New customers (no successful purchases)</option>
                <option value="returning">Returning customers</option>
              </select>
            </Field>
            <Field label="Starts" hint="Leave empty to start immediately.">
              <input type="datetime-local" className={inputClass()} value={editing.draft.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
            </Field>
            <Field label="Ends" hint="Leave empty for no end date.">
              <input type="datetime-local" className={inputClass()} value={editing.draft.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
            </Field>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1 text-sm font-medium">
              Where it applies <span className="font-normal text-gray-600 dark:text-[#9FB3B7]">(none selected means every service)</span>
            </legend>
            <div className="flex flex-wrap gap-4">
              {PROMO_SERVICES.map((service) => (
                <label key={service.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={editing.draft.services.includes(service.id)}
                    onChange={(e) => set(
                      "services",
                      e.target.checked
                        ? [...editing.draft.services, service.id]
                        : editing.draft.services.filter((item) => item !== service.id),
                    )}
                  />
                  {service.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={editing.draft.active} onChange={(e) => set("active", e.target.checked)} />
            Event is on
          </label>
          {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={close}>Cancel</button>
            <button
              type="button"
              className={btnPrimary}
              disabled={pending}
              onClick={() => run(
                () => editing.id
                  ? updatePromotionEvent(editing.id, toInput(editing.draft))
                  : createPromotionEvent(toInput(editing.draft)),
                () => setEditing(null),
              )}
            >
              {pending ? "Saving..." : "Save event"}
            </button>
          </div>
        </Modal>
      )}
      {deleting && (
        <Modal title="Delete promotional event?" onClose={close}>
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
            Delete {deleting.name}? An event that has been used cannot be deleted. Turn it off instead.
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-[#C8432B]">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={btnGhost} disabled={pending} onClick={close}>Cancel</button>
            <button type="button" className={btnDanger} disabled={pending} onClick={() => run(() => removePromotionEvent(deleting.id), () => setDeleting(null))}>
              {pending ? "Deleting..." : "Delete"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
