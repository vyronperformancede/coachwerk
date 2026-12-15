"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";

/** Einfacher modaler Dialog für Trainings-Werkzeuge (Timer, Scheiben-Rechner, Tauschen, Kamera). */
/** keepMounted: Inhalt bleibt nach dem ersten Öffnen erhalten (z. B. laufender Intervall-Timer beim Schließen). */
export function ToolDialog({ open, onClose, title, children, wide = false, keepMounted = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; keepMounted?: boolean }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [wasOpened, setWasOpened] = useState(open);
  if (open && !wasOpened) setWasOpened(true);
  const id = `tool-${title.replace(/\W+/g, "-").toLowerCase()}`;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={id}
      className={`m-auto max-h-[calc(100dvh-1rem)] ${wide ? "w-[min(720px,calc(100vw-1rem))]" : "w-[min(560px,calc(100vw-1rem))]"} overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70`}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface p-4">
        <h2 id={id} className="min-w-0 truncate font-semibold">{title}</h2>
        <button type="button" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {(open || (keepMounted && wasOpened)) && <div className="p-4">{children}</div>}
    </dialog>
  );
}
