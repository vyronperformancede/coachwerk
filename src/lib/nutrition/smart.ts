/* -------------------------------------------------------------------------
 * Ernährung ohne KI: Wochen-Kalorienkonto (N4), Augenmaß-Training (N10),
 * Tracking-Pause mit Plan (N12).
 * ----------------------------------------------------------------------- */

// ---------- N4: Wochen-Kalorienkonto ----------
export interface BankDay { date: string; kcal: number; count: number }
export interface WeekBank {
  budget: number;
  /** Summe (Ziel − gegessen) der abgeschlossenen, erfassten Tage: + = gespart, − = darüber */
  balance: number;
  /** Abgeschlossene Tage ohne Einträge (zählen nicht mit) */
  missing: number;
  /** Verbleibende Tage inkl. heute */
  daysLeft: number;
  /** Vorschlag je verbleibendem Tag (begrenzt auf 80–125 % des Tagesziels) */
  perDay: number | null;
  /** Vorschlag wurde begrenzt */
  capped: boolean;
  /** Abweichung je Tag (null = nicht erfasst / Pause / noch offen) */
  perDayBalance: (number | null)[];
}

export const BANK_MIN = 0.8;
export const BANK_MAX = 1.25;

/**
 * Wochenkonto: Tagesziel × 7 als Budget. Abgeschlossene Tage (vor `today`) mit Einträgen gehen mit
 * Ziel − gegessen ins Konto ein; der Rest wird auf die verbleibenden Tage verteilt.
 * `skip` = Tage, die nicht zählen (z. B. Tracking-Pause).
 */
export function weekBank(goal: number, days: BankDay[], today: string, skip: (d: string) => boolean = () => false): WeekBank {
  const counted = days.filter((d) => !skip(d.date));
  const closed = counted.filter((d) => d.date < today);
  const logged = closed.filter((d) => d.count > 0);
  const balance = Math.round(logged.reduce((s, d) => s + (goal - d.kcal), 0));
  const daysLeft = counted.filter((d) => d.date >= today).length;
  let perDay: number | null = null;
  let capped = false;
  if (daysLeft > 0) {
    const raw = goal + balance / daysLeft;
    const lo = goal * BANK_MIN, hi = goal * BANK_MAX;
    capped = raw < lo || raw > hi;
    perDay = Math.round(Math.min(hi, Math.max(lo, raw)) / 10) * 10;
  }
  return {
    budget: goal * counted.length,
    balance,
    missing: closed.length - logged.length,
    daysLeft,
    perDay,
    capped,
    perDayBalance: days.map((d) => (skip(d.date) || d.date >= today || d.count === 0 ? null : Math.round(goal - d.kcal))),
  };
}

// ---------- N10: Augenmaß-Training ----------
export interface EyeballEntry { at: string; guess: number; actual: number }
export const EYEBALL_KEY = "cw-eyeball";
export const EYEBALL_LOG_KEY = "cw-eyeball-log";
export const EYEBALL_LOG_MAX = 60;

/** Abweichung in Prozent (Betrag), bezogen auf den echten Wert. */
export const eyeballError = (e: { guess: number; actual: number }) => (e.actual > 0 ? Math.abs(e.guess - e.actual) / e.actual * 100 : 0);

export interface EyeballStats { count: number; avgError: number; recentError: number | null; earlyError: number | null; hits: number }

/** Mittlere Abweichung, Treffer (≤ 10 %) und Vergleich erste vs. letzte 10 Schätzungen. */
export function eyeballStats(log: EyeballEntry[]): EyeballStats | null {
  const list = log.filter((e) => e.actual > 0);
  if (!list.length) return null;
  const avg = (xs: EyeballEntry[]) => Math.round(xs.reduce((s, e) => s + eyeballError(e), 0) / xs.length);
  return {
    count: list.length,
    avgError: avg(list),
    hits: list.filter((e) => eyeballError(e) <= 10).length,
    earlyError: list.length >= 20 ? avg(list.slice(0, 10)) : null,
    recentError: list.length >= 20 ? avg(list.slice(-10)) : null,
  };
}

// ---------- N12: Tracking-Pause mit Plan ----------
export const PAUSE_MODES = ["maintain", "weigh", "free"] as const;
export type PauseMode = (typeof PAUSE_MODES)[number];
export const PAUSE_MAX_DAYS = 42;

export interface TrackingPause { from: string; until: string; mode: PauseMode }

export const parsePause = (s: { pause_from?: string | null; pause_until?: string | null; pause_mode?: string | null } | null | undefined): TrackingPause | null =>
  s?.pause_from && s.pause_until && (PAUSE_MODES as readonly string[]).includes(s.pause_mode ?? "")
    ? { from: s.pause_from, until: s.pause_until, mode: s.pause_mode as PauseMode } : null;

export const inPause = (p: TrackingPause | null, date: string) => !!p && date >= p.from && date <= p.until;

/** Tage zwischen zwei ISO-Daten (inklusive beider). */
export const pauseDays = (from: string, until: string) => Math.round((Date.parse(`${until}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
