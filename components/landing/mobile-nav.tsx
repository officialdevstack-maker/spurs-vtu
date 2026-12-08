"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";

type NavItem = { href: string; label: string };

export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0 md:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? "Close main menu" : "Open main menu"}
        aria-expanded={open}
        aria-controls="mobile-main-navigation"
        onClick={() => setOpen((current) => !current)}
        className="grid size-10 place-items-center rounded-lg text-gray-600 outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#12343B] dark:text-[#9FB3B7] dark:hover:bg-white/10 dark:focus-visible:ring-[#F2B632]"
      >
        {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
      </button>
      <nav
        id="mobile-main-navigation"
        aria-label="Mobile main"
        hidden={!open}
        className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-gray-200 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-[#10262B]"
      >
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 outline-none hover:bg-gray-100 hover:text-[#12343B] focus-visible:ring-2 focus-visible:ring-[#12343B] dark:text-[#9FB3B7] dark:hover:bg-white/5 dark:hover:text-white dark:focus-visible:ring-[#F2B632]"
              >
                {item.label}
              </a>
            </li>
          ))}
          <li className="border-t border-gray-200 pt-1 dark:border-white/10">
            <a
              href="/login"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 outline-none hover:bg-gray-100 hover:text-[#12343B] focus-visible:ring-2 focus-visible:ring-[#12343B] dark:text-[#9FB3B7] dark:hover:bg-white/5 dark:hover:text-white dark:focus-visible:ring-[#F2B632]"
            >
              Log in
            </a>
          </li>
        </ul>
      </nav>
    </div>
  );
}
