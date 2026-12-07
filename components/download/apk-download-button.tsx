"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Download, LoaderCircle } from "lucide-react";

export function ApkDownloadButton() {
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
  }, []);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (startingRef.current) {
      event.preventDefault();
      return;
    }

    startingRef.current = true;
    setStarting(true);
    timeoutRef.current = window.setTimeout(() => {
      startingRef.current = false;
      timeoutRef.current = null;
      setStarting(false);
    }, 2000);
  }

  return (
    <a
      href="/download/apk/current"
      download="spur-vtu.apk"
      onClick={handleClick}
      aria-disabled={starting}
      aria-busy={starting}
      className={`inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#F2B632] px-6 text-base font-semibold text-[#12343B] outline-none transition-[transform,box-shadow,background-color] duration-200 hover:bg-[#E5A720] focus-visible:ring-2 focus-visible:ring-[#12343B] motion-reduce:transition-none sm:w-auto ${starting ? "animate-pulse cursor-wait motion-reduce:animate-none" : "hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"}`}
    >
      {starting ? (
        <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <Download className="size-5" aria-hidden="true" />
      )}
      <span aria-live="polite">{starting ? "Starting download..." : "Download APK"}</span>
    </a>
  );
}
