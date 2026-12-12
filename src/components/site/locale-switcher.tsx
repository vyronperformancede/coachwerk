"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Globe } from "lucide-react";
import { useRouter } from "next/navigation";
import { locales, type Locale } from "@/i18n/config";
import { setLocaleAction } from "@/server/locale-actions";
import { cn } from "@/components/ui/cn";

/**
 * Sprachauswahl für öffentliche Seiten: Weltkugel mit Kürzel, öffnet eine Liste mit den Sprachnamen
 * in der jeweiligen Sprache (Endonyme). Schließt bei Escape und beim Tippen außerhalb.
 */
export function LocaleSwitcher({ current, label, names, align = "right" }: {
  current: Locale;
  label: string;
  names: Record<Locale, string>;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const choose = (l: Locale) => {
    setOpen(false);
    if (l === current) return;
    start(async () => { await setLocaleAction(l); router.refresh(); });
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox"
        aria-label={`${label}: ${names[current]}`} disabled={pending}
        className="flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm text-fg-2 hover:text-fg disabled:opacity-60">
        <Globe className="size-4" aria-hidden />
        <span className="font-medium uppercase">{current}</span>
      </button>
      {open && (
        <ul role="listbox" aria-label={label}
          className={cn("absolute top-12 z-40 w-40 rounded-xl border border-line bg-surface p-1.5 shadow-lg", align === "right" ? "right-0" : "left-0")}>
          {locales.map((l) => (
            <li key={l} role="option" aria-selected={l === current}>
              <button type="button" lang={l} onClick={() => choose(l)}
                className={cn("flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm hover:bg-bg-2",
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
