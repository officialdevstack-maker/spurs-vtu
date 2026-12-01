import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { KeyRound, ServerCrash, ShieldAlert } from "lucide-react";
import { ErrorScreen, errorGhost, errorPrimary } from "@/components/errors/error-screen";
import { spurs } from "@/lib/spurs";

export const metadata: Metadata = {
  title: "Sign-in problem | Spur VTU",
  robots: { index: false, follow: false },
};

const REASONS = {
  denied: {
    code: "Sign-in cancelled",
    icon: ShieldAlert,
    title: "You didn't finish signing in",
    text: "No problem. Nothing was changed on your account. Log in again whenever you're ready.",
  },
  exchange: {
    code: "Sign-in expired",
    icon: KeyRound,
    title: "That sign-in link has expired",
    text: "Sign-in links work once and only for a short time. Start again and it will take a few seconds.",
  },
  provider: {
    code: "Spurs unavailable",
    icon: ServerCrash,
    title: "We couldn't reach Spurs",
    text: "This is temporary. Wait a moment and try again.",
  },
} as const;

function getErrorView(reason: string | undefined) {
  if (reason === "denied") return REASONS.denied;
  if (reason === "provider") return REASONS.provider;
  return REASONS.exchange;
}

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  await connection();
  const { reason } = await searchParams;
  const view = getErrorView(typeof reason === "string" ? reason : undefined);

  return (
    <ErrorScreen code={view.code} icon={view.icon} title={view.title} text={view.text}>
      <a href={spurs.signInUrl("/dashboard")} className={errorPrimary}>
        Try again
      </a>
      <Link href="/" className={errorGhost}>
        Back to home
      </Link>
    </ErrorScreen>
  );
}
