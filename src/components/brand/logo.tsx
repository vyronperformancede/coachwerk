/**
 * Zentrale Logo-Komponente (Platzhalter bis zur finalen Markenfreigabe).
 * Für das finale Logo nur diese Datei bzw. public/brand/* ersetzen;
 * Name/Wortmarke kommen aus src/config/brand.ts.
 */
import { brand } from "@/config/brand";
import { cn } from "../ui/cn";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#111111" stroke="var(--cw-accent)" strokeWidth="1.5" />
      <path d="M9 10l7 13 7-13" fill="none" stroke="var(--cw-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={compact ? 28 : 32} />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-[0.2em] text-fg">{brand.wordmark}</span>
        <span className="mt-1 text-[9px] font-medium tracking-[0.24em] text-gold uppercase">{brand.wordmarkSub}</span>
      </span>
      <span className="sr-only">{brand.productName}</span>
    </span>
  );
}
