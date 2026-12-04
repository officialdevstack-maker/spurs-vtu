"use client";

import { ChevronDown, Check } from "lucide-react";
import { useId, useState } from "react";
import { Field, inputClass } from "@/components/admin/modal";
import { checkNetwork, detectNetwork, NETWORK_NAMES } from "@/lib/network-prefix";
import { groupPhone, normalizePhone } from "@/lib/phone";

type NetworkOption = { id: string; name: string };

export function PhoneNetworkField({
  phone,
  onPhoneChange,
  networks,
  network,
  onNetworkChange,
  error,
  bypass,
  onBypass,
}: {
  phone: string;
  onPhoneChange: (phone: string) => void;
  networks: NetworkOption[];
  network: NetworkOption;
  onNetworkChange: (networkId: string) => void;
  error?: string;
  bypass: boolean;
  onBypass: (next: boolean) => void;
}) {
  const base = useId();
  const [open, setOpen] = useState(false);
  const [manualChoice, setManualChoice] = useState(false);
  const check = checkNetwork(phone, network.id);
  const mismatch = check.status === "mismatch";
  const detectedName = mismatch ? NETWORK_NAMES[check.detected] ?? check.detected : null;

  function changePhone(value: string) {
    const next = normalizePhone(value).slice(0, 11);
    onPhoneChange(next);
    onBypass(false);
    if (!manualChoice) {
      const detected = detectNetwork(next);
      if (detected && detected !== network.id) onNetworkChange(detected);
    }
  }

  function chooseNetwork(id: string) {
    setOpen(false);
    setManualChoice(true);
    onBypass(false);
    if (id !== network.id) onNetworkChange(id);
  }

  const hint = mismatch
    ? `This looks like ${detectedName}, but ${network.name} is selected.`
    : phone.length === 11
      ? `${groupPhone(phone)} - ${network.name}`
      : `${network.name} selected. Tap the logo to change.`;

  return (
    <Field id={`${base}-phone`} label="Phone number" hint={hint} error={error}>
      <div className="relative">
        <button
          type="button"
          aria-label={`Network: ${network.name}. Change network`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="absolute left-2 top-2 z-10 flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-bold outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:hover:bg-white/10"
        >
          <NetworkBadge network={network} />
          <ChevronDown className="size-4 text-gray-500" aria-hidden="true" />
        </button>
        <input
          id={`${base}-phone`}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="0803 123 4567"
          value={groupPhone(phone)}
          onChange={(event) => changePhone(event.target.value)}
          aria-invalid={!!error}
          aria-describedby={`${base}-phone-note`}
          className={`${inputClass(!!error)} pl-24 tabular-nums`}
        />
        {open && (
          <div
            role="menu"
            aria-label="Choose network"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-xl border border-gray-200 bg-white p-1 shadow-lg dark:border-white/15 dark:bg-[#10262B]"
          >
            {networks.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={item.id === network.id}
                onClick={() => chooseNetwork(item.id)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:hover:bg-white/10"
              >
                <NetworkBadge network={item} />
                <span className="flex-1">{item.name}</span>
                {item.id === network.id && <Check className="size-4" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {mismatch && (
        <label htmlFor={`${base}-bypass`} className="mt-3 flex cursor-pointer items-start gap-3 text-sm font-medium">
          <input
            id={`${base}-bypass`}
            type="checkbox"
            checked={bypass}
            onChange={(event) => onBypass(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-[#1E8E4F]"
          />
          <span>This number is on {network.name} (for example, it was ported). Buy anyway.</span>
        </label>
      )}
    </Field>
  );
}

function NetworkBadge({ network }: { network: NetworkOption }) {
  const colors: Record<string, string> = {
    mtn: "bg-[#FFCC00] text-[#12343B]",
    glo: "bg-[#009D52] text-white",
    airtel: "bg-[#C8432B] text-white",
    "9mobile": "bg-[#6DB33F] text-white",
  };
  const fallback = network.name.slice(0, 2).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-black ${colors[network.id] ?? "bg-gray-200 text-[#12343B]"}`}
    >
      {fallback}
    </span>
  );
}
