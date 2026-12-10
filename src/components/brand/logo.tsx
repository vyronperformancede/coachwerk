/**
 * Zentrale Logo-Komponenten (VYRON A-I-1).
 * Grafiken und Maße kommen aus src/config/brand.ts (brand.logos); bei Markenänderungen dort bzw. in
 * public/brand/* tauschen. Die Grafiken sind für dunkle Hintergründe gestaltet (Gold/Silber mit Glanz).
 */
import Image from "next/image";
import { brand } from "@/config/brand";
import { cn } from "../ui/cn";

const { mark, wordmark, suffix, full } = brand.logos;
const w = (l: { width: number; height: number }, h: number) => Math.round((l.width / l.height) * h);

/** Bildmarke (V-Emblem). size = Höhe in px */
export function LogoMark({ size = 28, className, decorative = true }: { size?: number; className?: string; decorative?: boolean }) {
  return (
    <Image src={mark.src} width={w(mark, size)} height={size} alt={decorative ? "" : brand.logoAlt} aria-hidden={decorative || undefined}
      unoptimized priority className={cn("shrink-0 select-none", className)} draggable={false} />
  );
}

/** Kopfzeilen-Logo: Emblem + Wortmarke „VYRON“ + „A-I-1“ */
export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const markH = compact ? 26 : 32;
  const wordH = compact ? 13 : 16;
  const sufH = compact ? 9 : 11;
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)} role="img" aria-label={brand.logoAlt}>
      <LogoMark size={markH} />
      <span className="flex flex-col items-start gap-[3px]">
        <Image src={wordmark.src} width={w(wordmark, wordH)} height={wordH} alt="" aria-hidden unoptimized priority draggable={false} />
        <Image src={suffix.src} width={w(suffix, sufH)} height={sufH} alt="" aria-hidden unoptimized priority draggable={false} />
      </span>
    </span>
  );
}

/** Hauptlogo (Emblem, Wortmarke, A-I-1, Claim) für Startseite und Anmeldung. width = Breite in px */
export function LogoFull({ width = 240, className, priority = false }: { width?: number; className?: string; priority?: boolean }) {
  return (
    <Image src={full.src} width={width} height={Math.round((full.height / full.width) * width)} alt={brand.logoAlt}
      unoptimized priority={priority} className={cn("h-auto select-none", className)} draggable={false} />
  );
}
