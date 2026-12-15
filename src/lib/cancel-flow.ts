/**
 * Kündigen mit Rückhol-Angebot: Gründe, Pausendauer und das einmalige Rückhol-Angebot (reine Daten/Funktionen, getestet).
 * Kündigen bleibt immer mit einem Klick möglich (§ 312k BGB); Grund und Angebote sind freiwillig.
 */
import { z } from "zod";

export const CANCEL_REASONS = ["too_expensive", "not_using", "missing_feature", "switching", "technical", "temporary", "other"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
export const PAUSE_MONTHS = [1, 2, 3] as const;

/**
 * Einmaliges Rückhol-Angebot: Rabatt in Prozent auf die nächste Monatsrechnung (null = kein Rabattangebot).
 * Nur für Monatsabos; höchstens einmal je Organisation.
 */
export const RETENTION_PERCENT_OFF: number | null = 50;

export const cancelInputSchema = z.object({
  reason: z.enum(CANCEL_REASONS).optional().catch(undefined),
  comment: z.string().trim().max(500).optional().transform((v) => (v ? v.replace(/[<>]/g, "") : undefined)),
});

export interface CancelState {
  status: string;
  interval: "month" | "year" | null;
  cancelAtPeriodEnd: boolean;
  pauseUntil: string | null;
  retentionUsed: boolean;
  hasStripe: boolean;
  manualGrant: boolean;
}

/** Welche Möglichkeiten die Kündigungsseite anbietet. Kündigen selbst ist immer möglich, solange ein Abo läuft. */
export function cancelOptions(s: CancelState) {
  const running = s.hasStripe && !s.manualGrant && ["active", "trialing", "past_due", "paused"].includes(s.status);
  return {
    canCancel: running && !s.cancelAtPeriodEnd,
    canPause: running && !s.cancelAtPeriodEnd && s.status === "active",
    canDiscount: running && !s.cancelAtPeriodEnd && s.status === "active" && s.interval === "month" && !s.retentionUsed && RETENTION_PERCENT_OFF !== null,
    canResume: s.hasStripe && s.status === "paused" && s.pauseUntil !== null,
  };
}

/** Ende der Pause: heute plus N Monate (Monatsende wird begrenzt, z. B. 31.01. + 1 → 28./29.02.). */
export function pauseEnd(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}
