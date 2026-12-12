"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { LocaleButtons } from "./locale-switcher";

/**
 * Mobiles Dropdown-Menü der öffentlichen Seiten. Schließt sich beim Antippen eines Eintrags,
 * bei jedem Seitenwechsel, beim Tippen außerhalb und mit Escape.
 */
export function PublicMobileMenu({ links, cta, label, closeLabel, locale }: {
  links: { href: string; label: string }[];
  cta?: { href: string; label: string };
  label: string;
  closeLabel: string;
  /** Sprachauswahl am Ende des Menüs */
  locale?: { current: Locale; label: string; names: Record<Locale, string> };
}) {
  const pathname = usePathname();
  // Das Menü gilt nur für die Seite, auf der es geöffnet wurde: jeder Seitenwechsel (auch Zurück-Taste) schließt es
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpenOn(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenOn(null); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative md:hidden">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="site-mobile-nav"
        aria-label={open ? closeLabel : label}
        className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-fg-2 hover:text-fg">
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open && (
        <div id="site-mobile-nav" className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-surface p-2 shadow-lg">
          {links.map((l) => <Link key={l.href} href={l.href} onClick={close} className="block rounded-lg px-3 py-3 text-sm text-fg-2 hover:bg-bg-2 hover:text-fg">{l.label}</Link>)}
          {cta && <Link href={cta.href} onClick={close} className="block rounded-lg px-3 py-3 text-sm font-medium text-gold hover:bg-bg-2">{cta.label}</Link>}
          {locale && <LocaleButtons {...locale} onDone={close} className="mt-1 border-t border-line px-1 pt-2" />}
        </div>
      )}
    </div>
  );
}
