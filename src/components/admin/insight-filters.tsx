import Link from "next/link";
import type { ReactNode } from "react";

/** Filter-Chips als Links (ohne JavaScript): z. B. Zeitraum oder Kontoart einer Admin-Auswertung. */
export function FilterChips({ label, items }: { label: string; items: { href: string; label: ReactNode; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-fg-3">{label}:</span>
      {items.map((it) => (
        <Link key={it.href} href={it.href} aria-current={it.active ? "true" : undefined}
          className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm ${it.active ? "border-gold text-gold" : "border-line text-fg-2 hover:border-fg-3"}`}>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** Erlaubte Zeiträume in Tagen; ungültige Werte fallen auf den Standard zurück. */
export function pickDays(raw: unknown, allowed: readonly number[], fallback: number): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return allowed.includes(n) ? n : fallback;
}

/** Horizontaler Balken mit Prozentwert (Fortschritt zu einer Grenze o. Ä.). */
export function MeterBar({ value, max, tone = "gold", label }: { value: number; max: number; tone?: "gold" | "warning" | "danger"; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const color = tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-gold";
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
