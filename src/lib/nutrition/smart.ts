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
  /** Vorschlag für heute (erster verbleibender Tag), begrenzt auf 80–125 % des Tagesziels */
  perDay: number | null;
  /** Vorschlag wurde begrenzt */
  capped: boolean;
  /** Abweichung je Tag (null = nicht erfasst / Pause / noch offen) */
  perDayBalance: (number | null)[];
  /** Ziel je Tag: abgeschlossene Tage = Grundziel (inkl. Extra), offene Tage = Vorschlag; null = Pause */
  targets: (number | null)[];
  /** Alle verbleibenden Tage haben denselben Vorschlag */
  even: boolean;
  /** Gegessen in der Woche (gezählte Tage, inkl. heute und vorgeplanter Tage) */
  eaten: number;
}

export const BANK_MIN = 0.8;
export const BANK_MAX = 1.25;
export const BANK_BOOST_MAX = 1500;
export const BANK_MODES = ["even", "training"] as const;
export type BankMode = (typeof BANK_MODES)[number];

export interface BankOptions {
  /** Extra-kcal je Wochentag (0 = Montag); die Tage ohne Extra gleichen die Summe aus */
  boost?: number[];
  /** even = Rest gleichmäßig verteilen, training = bevorzugt auf geplante Trainingstage */
  mode?: BankMode;
  /** Geplante Trainingstage (0 = Montag) */
  trainingDays?: number[];
}

/** Wochentag eines ISO-Datums, 0 = Montag. */
export const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Erster Tag der Ernährungswoche, in die `date` fällt (`weekStart` 0 = Montag). */
export function bankWeekStart(date: string, weekStart = 0): string {
  const back = (weekdayOf(date) - weekStart + 7) % 7;
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * Wochenkonto: Tagesziel × gezählte Tage als Budget. Extra-kcal einzelner Wochentage (z. B. Samstag +500)
 * werden von den übrigen Tagen eingespart. Abgeschlossene Tage (vor `today`) mit Einträgen gehen mit
 * Ziel − gegessen ins Konto ein; der Rest wird auf die verbleibenden Tage verteilt (gleichmäßig oder
 * bevorzugt auf Trainingstage), je Tag begrenzt auf 80–125 % seines Ziels.
 * `skip` = Tage, die nicht zählen (z. B. Tracking-Pause).
 */
export function weekBank(goal: number, days: BankDay[], today: string, skip: (d: string) => boolean = () => false, opts: BankOptions = {}): WeekBank {
  const counted = days.filter((d) => !skip(d.date));
  const boostOf = (d: string) => Math.max(0, Math.min(BANK_BOOST_MAX, opts.boost?.[weekdayOf(d)] ?? 0));
  const boostSum = counted.reduce((s, d) => s + boostOf(d.date), 0);
  const plain = counted.filter((d) => boostOf(d.date) === 0).length;
  // Grundziel je Tag: Extra-Tage bekommen ihr Plus, die anderen sparen es gemeinsam ein
  const base = (d: string) => goal + (boostOf(d) > 0 ? boostOf(d) : plain ? -boostSum / plain : 0);
  const closed = counted.filter((d) => d.date < today);
  const logged = closed.filter((d) => d.count > 0);
  const balance = Math.round(logged.reduce((s, d) => s + (base(d.date) - d.kcal), 0));
  const open = counted.filter((d) => d.date >= today);
  const train = new Set(opts.trainingDays ?? []);
  const favored = opts.mode === "training" ? open.filter((d) => train.has(weekdayOf(d.date))) : [];
  let capped = false;
  const value = new Map(open.map((d) => [d.date, base(d.date)]));
  // Erst auf die bevorzugten Tage verteilen; was dort über die Grenze ginge, bekommen die übrigen offenen Tage
  const spread = (group: BankDay[], amount: number) => {
    if (!group.length) return amount;
    let rest = amount;
    for (const d of group) {
      const b = base(d.date), cur = value.get(d.date)!;
      const next = Math.min(b * BANK_MAX, Math.max(b * BANK_MIN, cur + amount / group.length));
      rest -= next - cur;
      value.set(d.date, next);
    }
    return rest;
  };
  let left = spread(favored.length ? favored : open, balance);
  if (favored.length && Math.abs(left) > 0.5) left = spread(open.filter((d) => !favored.includes(d)), left);
  if (Math.abs(left) > 0.5) capped = true;
  const suggestion = new Map([...value].map(([d, v]) => [d, round10(v)]));
  const first = open[0] ? suggestion.get(open[0].date)! : null;
  return {
    budget: Math.round(goal * counted.length),
    balance,
    missing: closed.length - logged.length,
    daysLeft: open.length,
    perDay: first,
    capped,
    perDayBalance: days.map((d) => (skip(d.date) || d.date >= today || d.count === 0 ? null : Math.round(base(d.date) - d.kcal))),
    targets: days.map((d) => (skip(d.date) ? null : suggestion.get(d.date) ?? round10(base(d.date)))),
    even: new Set(suggestion.values()).size <= 1,
    eaten: Math.round(counted.reduce((s, d) => s + d.kcal, 0)),
  };
}

/**
 * Makros für ein angepasstes Kalorienziel: Protein bleibt fix (Standard) und nur Kohlenhydrate und Fett
 * gleichen den Unterschied im Verhältnis ihrer kcal-Anteile aus; sonst werden alle drei mitskaliert.
 */
export function flexMacros(
  goals: { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null },
  target: number, proteinFixed = true,
): { protein_g: number | null; carbs_g: number | null; fat_g: number | null } {
  const { kcal, protein_g: p, carbs_g: c, fat_g: f } = goals;
  if (!kcal || target === kcal) return { protein_g: p, carbs_g: c, fat_g: f };
  if (!proteinFixed || c == null || f == null || c * 4 + f * 9 <= 0) {
    const r = target / kcal;
    const sc = (v: number | null) => (v == null ? null : Math.max(0, Math.round(v * r)));
    return { protein_g: sc(p), carbs_g: sc(c), fat_g: sc(f) };
  }
  const delta = target - kcal, ck = c * 4, fk = f * 9;
  return {
    protein_g: p,
    carbs_g: Math.max(0, Math.round(c + (delta * ck) / (ck + fk) / 4)),
    fat_g: Math.max(0, Math.round(f + (delta * fk) / (ck + fk) / 9)),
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
