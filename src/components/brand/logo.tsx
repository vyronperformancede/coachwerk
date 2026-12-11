/**
 * Zentrale Logo-Komponenten (A-I-1 by VYRON).
 * Grafiken und Maße kommen aus src/config/brand.ts (brand.logos); bei Markenänderungen dort bzw. in
 * public/branding/* tauschen. Die Grafiken sind für dunkle Hintergründe gestaltet (Gold/Silber mit Leuchteffekt).
 * Darstellung immer mit exaktem Seitenverhältnis, ohne CSS-Filter, Beschnitt oder Stauchung.
 * Im hellen Design stehen die Logos auf einer schwarzen Fläche (Klasse „brand-plate“, siehe globals.css),
 * damit Silber, Gold und Leuchteffekt erkennbar bleiben – das Logo selbst bleibt unverändert.
 */
import Image from "next/image";
import { brand } from "@/config/brand";
import { cn } from "../ui/cn";

const { mark, header, full } = brand.logos;
const w = (l: { width: number; height: number }, h: number) => Math.round((l.width / l.height) * h);

/** Bildmarke (Original-VYRON-V). size = Höhe in px */
export function LogoMark({ size = 28, className, decorative = true }: { size?: number; className?: string; decorative?: boolean }) {
  return (
    <Image src={mark.src} width={w(mark, size)} height={size} alt={decorative ? "" : brand.logoAlt} aria-hidden={decorative || undefined}
      unoptimized priority className={cn("shrink-0 select-none", className)} draggable={false} />
  );
}

/** Kopfzeilen-/Sidebar-Logo: horizontale Variante „V | A-I-1 by VYRON“ */
export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const h = compact ? 40 : 52;
  return (
    <span className={cn("brand-plate inline-flex shrink-0 align-middle", className)}>
      <Image src={header.src} width={w(header, h)} height={h} alt={brand.logoAlt}
        unoptimized priority className="shrink-0 select-none" draggable={false} />
    </span>
  );
}

/** Hauptlogo (CI-Komposition) für Startseite, Anmeldung und Druckansichten. width = Breite in px */
export function LogoFull({ width = 240, className, priority = false }: { width?: number; className?: string; priority?: boolean }) {
  return (
    <span className={cn("brand-plate brand-plate-full inline-block", className)} style={{ maxWidth: width }}>
      <Image src={full.src} width={width} height={Math.round((full.height / full.width) * width)} alt={brand.logoAlt}
        unoptimized priority={priority} className="block h-auto w-full select-none" draggable={false} />
    </span>
  );
}

/**
 * Logo für Druck-/PDF-Ansichten: Die Druckansicht ist weiß, die Logos sind für dunkle Flächen gestaltet.
 * Deshalb steht das unveränderte Kopfzeilen-Logo auf einer schwarzen Fläche (#080808), die auch beim
 * Drucken/PDF-Export erhalten bleibt (print-color-adjust: exact).
 */
export function PrintLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex rounded-lg bg-[#080808] px-3 py-2 [-webkit-print-color-adjust:exact] [print-color-adjust:exact]", className)}>
      <Logo compact className="brand-plate-none" />
    </span>
  );
}
