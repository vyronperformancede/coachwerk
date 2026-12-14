"use client";

import { useRef, useState } from "react";
import { Play, X } from "lucide-react";

interface Props {
  /** 16:9-Video; daneben liegt <name>-hoch.mp4 (9:16) für schmale Bildschirme. */
  src: string;
  poster: string;
  title: string;
  playLabel: string;
  closeLabel: string;
  note: string;
  /** Kleine Kachel mit Titel darunter (z. B. mehrere Videos nebeneinander auf /funktionen). */
  compact?: boolean;
}

/**
 * Vorschaubild einer Funktion; ein Klick öffnet das stumme Kurzvideo in einem Dialog.
 * Das Video wird erst beim Öffnen geladen; auf schmalen Bildschirmen im Hochformat.
 */
export function FeatureVideo({ src, poster, title, playLabel, closeLabel, note, compact = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<null | "wide" | "tall">(null);
  const show = () => { setOpen(matchMedia("(max-width: 639px)").matches ? "tall" : "wide"); ref.current?.showModal(); };
  const close = () => { ref.current?.close(); };
  return (
    <>
      {compact ? (
        <button type="button" onClick={show} data-testid="feature-video" aria-label={`${playLabel}: ${title}`}
          className="group block w-full min-w-0 text-left focus-visible:outline-2 focus-visible:outline-gold">
          <span className="relative block aspect-video overflow-hidden rounded-lg border border-line bg-bg">
            {/* eslint-disable-next-line @next/next/no-img-element -- statisches Vorschaubild, bereits passend skaliert */}
            <img src={poster} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/10">
              <span className="flex size-10 items-center justify-center rounded-full bg-gold text-on-gold shadow-lg"><Play className="size-4 fill-current" aria-hidden /></span>
            </span>
          </span>
          <span className="mt-1.5 block text-xs leading-snug text-fg-2 group-hover:text-fg">{title}</span>
        </button>
      ) : (
        <button type="button" onClick={show} data-testid="feature-video"
          className="group relative mb-4 block aspect-video w-full overflow-hidden rounded-lg border border-line bg-bg focus-visible:outline-2 focus-visible:outline-gold">
          {/* eslint-disable-next-line @next/next/no-img-element -- statisches Vorschaubild, bereits passend skaliert */}
          <img src={poster} alt={title} loading="lazy" decoding="async" className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/10">
            <span className="flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-medium text-on-gold shadow-lg">
              <Play className="size-4 fill-current" aria-hidden />{playLabel}
            </span>
          </span>
        </button>
      )}
      <dialog ref={ref} onClose={() => setOpen(null)} aria-label={title}
        className="m-auto w-[min(1100px,calc(100vw-1rem))] rounded-xl max-sm:w-[min(calc((100dvh-9rem)*9/16),calc(100vw-1rem))] border border-line bg-surface p-0 text-fg backdrop:bg-black/80">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <p className="font-semibold">{title}</p>
          <button type="button" onClick={close} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={closeLabel}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {open === "wide" && <video src={src} poster={poster} autoPlay muted loop playsInline controls className="block aspect-video w-full bg-black" />}
        {open === "tall" && <video src={src.replace(/\.mp4$/, "-hoch.mp4")} autoPlay muted loop playsInline controls className="block aspect-[9/16] w-full bg-black" />}
        <p className="px-4 py-2 text-xs text-fg-3">{note}</p>
      </dialog>
    </>
  );
}
