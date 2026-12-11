"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createFundingAccountsAfterAuth } from "@/app/fund-wallet/actions";
import { errorPrimary } from "@/components/errors/error-screen";

export function PostAuthCompletion({ returnTo }: { returnTo: string }) {
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    startTransition(async () => {
      try {
        const result = await createFundingAccountsAfterAuth();
        if (result.failed) {
          setFailed(true);
          return;
        }
        window.location.replace(returnTo);
      } catch {
        setFailed(true);
      }
    });
  }, [returnTo, startTransition]);

  return (
    <main className="mx-auto max-w-xl p-8 text-center">
      <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold">
        Preparing your bank accounts
      </h1>
      {failed ? (
        <>
          <p role="status" className="mt-3 text-sm text-gray-600 dark:text-[#9FB3B7]">
            Bank account setup could not be completed yet. You can continue and check back later.
          </p>
          <button
            type="button"
            className={`mt-6 ${errorPrimary}`}
            onClick={() => window.location.replace(returnTo)}
          >
            Continue
          </button>
        </>
      ) : (
        <p role="status" className="mt-3 text-sm text-gray-600 dark:text-[#9FB3B7]">
          Checking and preparing your available bank accounts…
        </p>
      )}
    </main>
  );
}
