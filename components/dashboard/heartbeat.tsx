"use client";

import { useEffect } from "react";
import { heartbeat } from "@/app/heartbeat";

const INTERVAL_MS = 3 * 60_000;
const MIN_GAP_MS = 60_000;

export function Heartbeat() {
  useEffect(() => {
    let last = 0;

    const ping = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      void heartbeat().catch((error: unknown) => {
        console.error("Could not update customer online presence.", error);
      });
    };

    ping();
    const timer = setInterval(ping, INTERVAL_MS);
    document.addEventListener("visibilitychange", ping);
    window.addEventListener("online", ping);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
      window.removeEventListener("online", ping);
    };
  }, []);

  return null;
}
