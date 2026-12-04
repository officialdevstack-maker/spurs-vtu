"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { saveProfileAction } from "@/app/dashboard/profile/actions";
import { THEMES, type ProfileSettings, type Theme } from "@/lib/profile";
import { applyTheme } from "@/lib/theme";

const card = "rounded-2xl border border-gray-200 bg-white dark:border-white/10 dark:bg-white/5";
const input =
  "h-11 w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] disabled:opacity-60 dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";
const muted = "text-gray-600 dark:text-[#9FB3B7]";
const profilePrimary =
  "h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] outline-none transition-colors hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-[#F2B632] dark:focus-visible:ring-offset-[#0B1B1F]";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <tbody className="divide-y divide-gray-200 dark:divide-white/10">
      <tr>
        <th colSpan={2} className="bg-gray-50 px-4 py-3 text-left dark:bg-white/5 sm:px-6">
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className={`mt-1 text-xs font-normal ${muted}`}>{hint}</p>}
        </th>
      </tr>
      {children}
    </tbody>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <tr>
      <th scope="row" className="px-4 py-3 text-left font-medium sm:px-6">
        {label}
        {hint && <span className={`mt-0.5 block text-xs font-normal ${muted}`}>{hint}</span>}
      </th>
      <td className="px-4 py-3 text-right sm:px-6">
        <input
          type="checkbox"
          role="switch"
          aria-label={label}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="size-5 align-middle accent-[#12343B] dark:accent-[#F2B632]"
        />
      </td>
    </tr>
  );
}

export function ProfileForm(props: {
  name: string;
  username: string | null;
  email: string;
  phone: string;
  settings: ProfileSettings;
  children?: ReactNode;
}) {
  const [phone, setPhone] = useState(props.phone);
  const [s, setS] = useState(props.settings);
  const [pending, start] = useTransition();
  const set = <K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) =>
    setS((previous) => ({ ...previous, [key]: value }));

  useEffect(() => applyTheme(props.settings.theme), [props.settings.theme]);

  function pickTheme(theme: Theme) {
    set("theme", theme);
    applyTheme(theme);
  }

  function save() {
    start(async () => {
      try {
        const result = await saveProfileAction({ phone, settings: s });
        if (result.ok) toast.success("Profile saved");
        else toast.error(result.error);
      } catch {
        toast.error("Could not save your profile. Try again.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className={`${card} overflow-hidden p-0`}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Profile settings</caption>
          <thead className="sr-only">
            <tr><th scope="col">Setting</th><th scope="col">Value</th></tr>
          </thead>
          <Section title="Your details" hint={`Name and email come from your Spurs account${props.username ? ` (@${props.username})` : ""}. Change them there.`}>
            <tr>
              <th scope="row" className="w-2/5 px-4 py-3 text-left font-medium sm:px-6">
                <label htmlFor="profile-name">Name</label>
              </th>
              <td className="px-4 py-3 sm:px-6">
                <input id="profile-name" className={input} value={props.name} disabled readOnly />
              </td>
            </tr>
            <tr>
              <th scope="row" className="px-4 py-3 text-left font-medium sm:px-6">
                <label htmlFor="profile-email">Email</label>
              </th>
              <td className="px-4 py-3 sm:px-6">
                <input id="profile-email" className={input} value={props.email} disabled readOnly />
              </td>
            </tr>
            <tr>
              <th scope="row" className="px-4 py-3 text-left font-medium sm:px-6">
                <label htmlFor="profile-phone">Phone number</label>
                <span className={`mt-0.5 block text-xs font-normal ${muted}`}>Pre-filled at checkout.</span>
              </th>
              <td className="px-4 py-3 sm:px-6">
                <input
                  id="profile-phone"
                  className={input}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0803 123 4567"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </td>
            </tr>
          </Section>

          <Section title="Notifications" hint="In-app notifications and security alerts are always on.">
            <Toggle label="Email" checked={s.notifyEmail} onChange={(value) => set("notifyEmail", value)} />
            <Toggle label="SMS" checked={s.notifySms} onChange={(value) => set("notifySms", value)} />
            <Toggle label="Push" checked={s.notifyPush} onChange={(value) => set("notifyPush", value)} />
            <Toggle label="Transaction updates" hint="Receipts and status changes." checked={s.notifyTransactions} onChange={(value) => set("notifyTransactions", value)} />
            <Toggle label="Offers and announcements" hint="Promotions and news from Spur VTU." checked={s.notifyPromotions} onChange={(value) => set("notifyPromotions", value)} />
          </Section>

          <Section title="Transactions">
            <Toggle label="Use cashback by default" hint="Ticks “Use cashback” for you at checkout." checked={s.useCashbackDefault} onChange={(value) => set("useCashbackDefault", value)} />
            <Toggle label="Confirm before buying" hint="Show a summary to confirm before payment." checked={s.confirmPurchases} onChange={(value) => set("confirmPurchases", value)} />
          </Section>

          <Section title="Login" hint="Your password and two-step verification are managed in your Spurs account.">
            <Toggle label="Login alerts" hint="Tell me when my account signs in." checked={s.loginAlerts} onChange={(value) => set("loginAlerts", value)} />
          </Section>

          <Section title="Theme">
            <tr>
              <th scope="row" className="px-4 py-3 text-left font-medium sm:px-6">Appearance</th>
              <td className="px-4 py-3 sm:px-6">
                <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-2">
                  {THEMES.map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      role="radio"
                      aria-checked={s.theme === theme}
                      onClick={() => pickTheme(theme)}
                      className={`h-10 rounded-xl border px-4 text-sm font-medium capitalize outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:focus-visible:ring-[#F2B632] ${
                        s.theme === theme
                          ? "border-[#F2B632] bg-[#F2B632] text-[#12343B] hover:bg-[#E5A720]"
                          : "border-gray-300 dark:border-white/15"
                      }`}
                    >
                      {theme}
                    </button>
                  ))}
                </div>
              </td>
            </tr>
          </Section>
          {props.children}
        </table>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={pending} className={profilePrimary}>
          {pending ? "Saving..." : "Save changes"}
        </button>
      </div>
    </div>
  );
}
