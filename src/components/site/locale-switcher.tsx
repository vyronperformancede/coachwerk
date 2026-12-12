"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Globe } from "lucide-react";
import { locales, type Locale } from "@/i18n/config";
import { setLocaleAction } from "@/server/locale-actions";
import { cn } from "@/components/ui/cn";

function useSwitch(onDone?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (l: Locale) => start(async () => {
    const res = await setLocaleAction(l);
    onDone?.();
    if (res.ok) router.refresh();
  });
  return { pending, choose };
}

/** Sprachauswahl als Aufklappliste für die Kopfzeile der öffentlichen Seiten (ab Tablet-Breite). */
export function LocaleSwitcher({ current, label, names, className }: {
  current: Locale; label: string; names: Record<Locale, string>; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pending, choose } = useSwitch(() => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true"
        disabled={pending}
        className="flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-fg-2 hover:text-fg disabled:opacity-60">
        <Globe className="size-4" aria-hidden />
        <span className="font-medium uppercase">{current}</span>
        <span className="sr-only">{` – ${label}: ${names[current]}`}</span>
        <ChevronDown className="size-3.5" aria-hidden />
      </button>
      {open && (
        <ul className="absolute right-0 top-11 z-40 w-40 rounded-xl border border-line bg-surface p-1 shadow-lg" aria-label={label}>
          {locales.map((l) => (
            <li key={l}>
              <button type="button" lang={l} onClick={() => (l === current ? setOpen(false) : choose(l))} aria-current={l === current ? "true" : undefined}
                className={cn("flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-bg-2",
                  l === current ? "text-gold" : "text-fg-2 hover:text-fg")}>
                {names[l]}
                {l === current && <Check className="size-4" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Sprachauswahl als Reihe von Schaltflächen (Mobilmenü, Anmelde- und Registrierungsseiten). */
export function LocaleButtons({ current, label, names, onDone, className }: {
  current: Locale; label: string; names: Record<Locale, string>; onDone?: () => void; className?: string;
}) {
  const { pending, choose } = useSwitch(onDone);
  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-1", className)}>
      <Globe className="mr-1 size-4 shrink-0 text-fg-3" aria-hidden />
      {locales.map((l) => (
        <button key={l} type="button" lang={l} title={names[l]} aria-pressed={l === current} disabled={pending}
          onClick={() => (l === current ? onDone?.() : choose(l))}
          className={cn("min-h-11 min-w-11 cursor-pointer rounded-lg px-2 text-sm font-medium uppercase disabled:opacity-60",
            l === current ? "bg-bg-2 text-gold" : "text-fg-2 hover:bg-bg-2 hover:text-fg")}>
          {l}<span className="sr-only">{` ${names[l]}`}</span>
        </button>
      ))}
    </div>
  );
}
