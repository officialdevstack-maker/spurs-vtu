"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, FormError, Sheet, btnGhost, btnPrimary, inputClass } from "@/components/admin/modal";
import {
  PROVIDER_SERVICES,
  PROVIDER_HEADER_NAMES,
  type HttpMethod,
  type Provider,
  type ProviderEndpoint,
  type ProviderHeader,
  type ProviderService,
} from "@/lib/admin/providers";
import type { ResponseMap } from "@/lib/admin/providers";
import type { EndpointFields } from "@/lib/db/providers";
import type { ActionResult } from "@/app/admin/gateways/providers/actions";
import { ResponseMapFields } from "./response-map-fields";

export function EndpointDialog({
  provider,
  endpoint,
  onSubmit,
  onClose,
}: {
  provider: Provider;
  endpoint?: ProviderEndpoint;
  onSubmit: (input: EndpointFields) => Promise<ActionResult>;
  onClose: () => void;
}) {
  const base = useId();
  const taken = new Set(provider.endpoints.map((item) => item.service));
  const available = PROVIDER_SERVICES.filter((item) => item.id === endpoint?.service || !taken.has(item.id));
  const [service, setService] = useState<ProviderService>(endpoint?.service ?? available[0]?.id ?? "airtime");
  const [method, setMethod] = useState<HttpMethod>(endpoint?.method ?? "POST");
  const [path, setPath] = useState(endpoint?.path ?? "");
  const [bodyTemplate, setBodyTemplate] = useState(endpoint?.bodyTemplate ?? "");
  const [headers, setHeaders] = useState<ProviderHeader[]>(endpoint?.headers ?? []);
  const [responseMap, setResponseMap] = useState<ResponseMap>(endpoint?.responseMap ?? {});
  const [smsAuthOverride, setSmsAuthOverride] = useState(endpoint?.authTypeOverride === "api_key_header");
  const [smsApiKey, setSmsApiKey] = useState("");
  const [active, setActive] = useState(endpoint?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bodyHint =
    service === "sms"
      ? "Bulk SMS placeholders: {sender} {number} {message} {reference}. The provider requires {reference} as request-id."
      : service === "airtime"
      ? "Airtime placeholders: {phone} {amount} {network} {type} {plan} {reference}. {plan} is null for airtime; use {type} for the network type (for example VTU)."
      : service === "cable"
        ? "Cable placeholders: {phone} {amount} {operator} {plan} {smartcard} {reference}. Map each local operator to the provider's cable ID in Cable operator codes."
        : "Placeholders: {phone} {amount} {network} {plan} {type} {reference} {meter} {decoder} {disco} {username} {password}";
  const bodyPlaceholder =
    service === "sms"
      ? '{"sender": {sender}, "number": {number}, "message": {message}, "request-id": {reference}}'
      : service === "airtime"
      ? '{"network": {network}, "mobile_number": {phone}, "amount": {amount}, "plan": {plan}}'
      : service === "cable"
        ? '{"cable": {operator}, "cable_plan": {plan}, "iuc": {smartcard}, "request-id": {reference}}'
        : '{"network": {network}, "mobile_number": {phone}, "plan": {plan}}';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);

    startTransition(async () => {
      try {
        const result = await onSubmit({
          service,
          method,
          path,
          bodyTemplate,
          headers,
          responseMap,
          authTypeOverride: service === "sms" && smsAuthOverride ? "api_key_header" : null,
          authSecretOverride: service === "sms" && smsAuthOverride ? smsApiKey : "",
          active,
        });
        if (result.ok) {
          toast.success(endpoint ? "Endpoint updated" : "Endpoint added");
          onClose();
        } else {
          setError(result.error);
        }
      } catch (cause) {
        console.error("[providers] Failed to save endpoint", cause);
        setError("Could not save the endpoint. Please try again.");
      }
    });
  }

  return (
    <Sheet title={endpoint ? "Edit endpoint" : `Add endpoint to ${provider.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <FormError>{error}</FormError>}

        <Field id={`${base}-service`} label="Service" hint="Each provider has one endpoint per service.">
          <select
            id={`${base}-service`}
            value={service}
            disabled={!!endpoint}
            onChange={(event) => {
              const nextService = event.target.value as ProviderService;
              setService(nextService);
              if (nextService === "networks" || nextService === "data_plans") setMethod("GET");
              if (nextService !== "sms") {
                setSmsAuthOverride(false);
                setSmsApiKey("");
              }
            }}
            className={inputClass()}
          >
            {available.length === 0 && <option value="">All services added</option>}
            {available.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4">
          <Field id={`${base}-method`} label="Method">
            <select
              id={`${base}-method`}
              value={method}
              onChange={(event) => setMethod(event.target.value as HttpMethod)}
              className={inputClass()}
            >
              <option value="POST" disabled={service === "networks" || service === "data_plans"}>POST</option>
              <option value="GET">GET</option>
            </select>
          </Field>
          <Field id={`${base}-path`} label="Path" hint={`Appended to ${provider.baseUrl}`}>
            <input
              id={`${base}-path`}
              autoFocus
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder={
                service === "networks"
                  ? "/api/v1/plans/networks"
                  : service === "data_plans"
                    ? "/api/v1/plans/data"
                    : "/api/data/"
              }
              maxLength={300}
              className={`${inputClass()} font-[family-name:var(--font-geist-mono)] text-sm`}
            />
          </Field>
        </div>

        {service === "data_plans" && (
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
            Sync compares all active provider catalogs. Each catalog must return{" "}
            <code className="font-[family-name:var(--font-geist-mono)]">
              {"{ status: \"success\", data: [{ plan_id, network, plan_name, plan_type, plan_day, amount }] }"}
            </code>
            .
          </p>
        )}

        {service === "cable_plans" && (
          <p className="text-sm text-gray-600 dark:text-[#9FB3B7]">
            The catalog must return{" "}
            <code className="font-[family-name:var(--font-geist-mono)]">
              {"{ status: \"success\", data: [{ plan_id, cable_name, plan_name, plan_price }] }"}
            </code>
            .
          </p>
        )}

        {method === "POST" && (
          <Field
            id={`${base}-body`}
            label="Body template"
            hint={bodyHint}
          >
            <textarea
              id={`${base}-body`}
              value={bodyTemplate}
              onChange={(event) => setBodyTemplate(event.target.value)}
              rows={5}
              maxLength={2000}
              spellCheck={false}
              placeholder={bodyPlaceholder}
              className="w-full rounded-xl border border-[#BFCFD2] bg-white px-4 py-3 font-[family-name:var(--font-geist-mono)] text-sm text-[#12343B] outline-none transition-colors placeholder:text-[#7C9195] focus-visible:border-[#12343B] focus-visible:ring-2 focus-visible:ring-[#12343B]/25"
            />
          </Field>
        )}

        {service === "sms" && (
          <fieldset className="space-y-3 rounded-2xl border border-gray-200 p-4 dark:border-white/10">
            <legend className="px-1 text-sm font-semibold">SMS endpoint authentication</legend>
            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={smsAuthOverride}
                onChange={(event) => {
                  setSmsAuthOverride(event.target.checked);
                  if (!event.target.checked) setSmsApiKey("");
                }}
                className="size-5 accent-[#1E8E4F]"
              />
              Use a separate API key for this endpoint
            </label>
            {smsAuthOverride && (
              <>
                <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">
                  Other Bilalsadasub services keep using the provider login. Enter “Token ” followed by the SMS API key; it is encrypted and hidden after saving.
                  {endpoint?.hasAuthSecretOverride && !smsApiKey ? " A key is currently saved; leave blank to keep it." : ""}
                </p>
                <Field id={`${base}-sms-key`} label="Authorization header value">
                  <input
                    id={`${base}-sms-key`}
                    type="password"
                    autoComplete="new-password"
                    value={smsApiKey}
                    onChange={(event) => setSmsApiKey(event.target.value)}
                    placeholder={endpoint?.hasAuthSecretOverride ? "Saved and hidden" : "Token your_api_key"}
                    maxLength={500}
                    className={`${inputClass()} font-[family-name:var(--font-geist-mono)] text-sm`}
                  />
                </Field>
              </>
            )}
          </fieldset>
        )}

        <fieldset className="space-y-3 rounded-2xl border border-gray-200 p-4 dark:border-white/10">
          <legend className="px-1 text-sm font-semibold">Custom headers</legend>
          <p className="text-xs text-gray-600 dark:text-[#9FB3B7]">
            Optional headers sent with this endpoint. Built-in authentication and JSON content headers take precedence.
          </p>
          {headers.map((header, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]">
              <select
                aria-label={`Header ${index + 1} name`}
                value={header.name}
                onChange={(event) =>
                  setHeaders(headers.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, name: event.target.value } : item,
                  ))
                }
                className={inputClass()}
              >
                {PROVIDER_HEADER_NAMES.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <input
                aria-label={`Header ${index + 1} value`}
                value={header.value}
                onChange={(event) =>
                  setHeaders(headers.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, value: event.target.value } : item,
                  ))
                }
                placeholder="Header value"
                autoComplete="off"
                maxLength={2000}
                className={`${inputClass()} font-[family-name:var(--font-geist-mono)] text-sm`}
              />
              <button
                type="button"
                onClick={() => setHeaders(headers.filter((_item, itemIndex) => itemIndex !== index))}
                aria-label={`Remove header ${index + 1}`}
                className={btnGhost}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setHeaders([...headers, { name: PROVIDER_HEADER_NAMES[0], value: "" }])}
            disabled={headers.length >= 20}
            className={btnGhost}
          >
            Add header
          </button>
        </fieldset>

        <ResponseMapFields service={service} value={responseMap} onChange={setResponseMap} />

        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="size-5 accent-[#1E8E4F]"
          />
          Use this endpoint
        </label>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" disabled={pending || available.length === 0} className={btnPrimary}>
            {pending ? "Saving…" : endpoint ? "Save endpoint" : "Add endpoint"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
