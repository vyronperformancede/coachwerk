"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { labGlossaryKey } from "@/lib/health/lab-glossary";

/** Kleines Fragezeichen neben einem Laborwert mit kurzer, allgemeiner Erklärung (nur für bekannte Werte). */
export function LabInfo({ marker }: { marker: string }) {
  const { t } = useT();
  const key = labGlossaryKey(marker);
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  if (!key) return null;
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id}
        aria-label={t("health.glossaryTitle", { marker })} data-testid="lab-info"
        className="inline-flex size-8 items-center justify-center rounded-full text-fg-3 hover:text-gold focus-visible:text-gold">
        <HelpCircle className="size-4" aria-hidden />
      </button>
      {open && (
        <span id={id} role="note"
          className="absolute left-0 top-full z-30 mt-1 block w-72 max-w-[80vw] rounded-lg border border-line bg-surface p-3 text-left text-sm font-normal text-fg-2 shadow-lg">
          <span className="mb-1 block font-semibold text-fg">{t("health.glossaryTitle", { marker })}</span>
          <span className="block">{t(`health.glossary.${key}` as MessageKey)}</span>
          <span className="mt-2 block text-xs text-fg-3">{t("health.glossaryNote")}</span>
        </span>
      )}
    </span>
  );
}
