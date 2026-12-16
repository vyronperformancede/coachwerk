/**
 * Zyklusbasiertes Training und Ernährung: Schätzung der Zyklusphase aus eigenen Einträgen.
 * Reine Funktionen (Server und Client), damit sie ohne Datenbank getestet werden können.
 *
 * Wichtig: Das ist eine einfache Kalender-Schätzung (Eisprung ≈ 14 Tage vor der nächsten Periode),
 * keine Verhütungsmethode, keine Fruchtbarkeitsbestimmung und keine Diagnose.
 */

export type CycleType = "natural" | "hormonal" | "irregular";
export type CyclePhase = "menstrual" | "follicular" | "ovulatory" | "luteal";
export type Intensity = "easy" | "normal" | "push" | "moderate";

export const CYCLE_TYPES: CycleType[] = ["natural", "hormonal", "irregular"];
export const PHASES: CyclePhase[] = ["menstrual", "follicular", "ovulatory", "luteal"];
export const CYCLE_LENGTH = { min: 21, max: 45, default: 28 } as const;
export const PERIOD_LENGTH = { min: 2, max: 10, default: 5 } as const;
export const LUTEAL_KCAL = { min: 0, max: 300, default: 150 } as const;
export const LIGHTER_PCT = 10;
/** So viele Tage über der erwarteten Zykluslänge zeigen wir noch eine Phase, danach „Periode eintragen“. */
const OVERDUE_GRACE = 7;
/** Blutungstage mit weniger Abstand gehören zur selben Periode. */
const SAME_PERIOD_GAP = 10;

export interface CycleEntryLite { entry_date: string; flow: string | null; wellbeing?: number | null }
export interface CycleSettingsLite {
  cycle_type: CycleType; avg_cycle_length: number; period_length: number; last_period_start: string | null;
  adapt_training: boolean; adapt_nutrition: boolean; luteal_kcal: number; sync_consent_at: string | null;
}

const DAY = 86_400_000;
const toDay = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const daysBetween = (a: string, b: string) => Math.round((toDay(b) - toDay(a)) / DAY);
export const addDays = (iso: string, n: number) => new Date(toDay(iso) + n * DAY).toISOString().slice(0, 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const isBleeding = (flow: string | null) => flow === "light" || flow === "medium" || flow === "heavy";

/** Erste Tage jeder eingetragenen Periode (Schmierblutung zählt nicht), aufsteigend. */
export function periodStarts(entries: CycleEntryLite[]): string[] {
  const days = [...new Set(entries.filter((e) => isBleeding(e.flow)).map((e) => e.entry_date))].sort();
  const starts: string[] = [];
  let prev: string | null = null;
  for (const d of days) {
    if (!prev || daysBetween(prev, d) > SAME_PERIOD_GAP) starts.push(d);
    prev = d;
  }
  return starts;
}

/** Durchschnittliche Zykluslänge aus den letzten (bis zu 6) plausiblen Abständen, sonst die Angabe der Nutzerin. */
export function averageCycleLength(starts: string[], fallback: number): { length: number; measured: number } {
  const gaps: number[] = [];
  for (let i = 1; i < starts.length; i += 1) {
    const g = daysBetween(starts[i - 1], starts[i]);
    if (g >= CYCLE_LENGTH.min && g <= CYCLE_LENGTH.max) gaps.push(g);
  }
  const recent = gaps.slice(-6);
  if (recent.length === 0) return { length: clamp(Math.round(fallback), CYCLE_LENGTH.min, CYCLE_LENGTH.max), measured: 0 };
  return { length: Math.round(recent.reduce((s, g) => s + g, 0) / recent.length), measured: recent.length };
}

export interface PhaseInfo {
  status: "ok";
  phase: CyclePhase;
  cycleDay: number;
  cycleLength: number;
  periodLength: number;
  ovulationDay: number;
  lastStart: string;
  nextPeriod: string;
  /** Wie viele echte Zyklen die Schätzung stützen (0 = nur Angabe der Nutzerin). */
  measuredCycles: number;
  /** Tage, an denen die Phasen wechseln (für die Phasenleiste). */
  boundaries: { phase: CyclePhase; from: number; to: number }[];
}
export type PhaseResult = PhaseInfo | { status: "no_data" | "overdue" | "not_applicable"; lastStart: string | null };

/** Phasengrenzen für einen Zyklus: Menstruation, Follikelphase, Eisprung-Fenster (±1 Tag), Lutealphase. */
export function phaseBoundaries(cycleLength: number, periodLength: number) {
  const ovulationDay = clamp(cycleLength - 14, periodLength + 2, cycleLength - 5);
  return {
    ovulationDay,
    boundaries: [
      { phase: "menstrual" as const, from: 1, to: periodLength },
      { phase: "follicular" as const, from: periodLength + 1, to: ovulationDay - 2 },
      { phase: "ovulatory" as const, from: ovulationDay - 1, to: ovulationDay + 1 },
      { phase: "luteal" as const, from: ovulationDay + 2, to: cycleLength },
    ].filter((b) => b.to >= b.from),
  };
}

export function phaseForDay(cycleDay: number, cycleLength: number, periodLength: number): CyclePhase {
  const { boundaries } = phaseBoundaries(cycleLength, periodLength);
  // Über die erwartete Länge hinaus bleibt es Lutealphase (Periode verspätet sich)
  return boundaries.find((b) => cycleDay >= b.from && cycleDay <= b.to)?.phase ?? "luteal";
}

/** Phase an einem Tag aus Einstellungen und Einträgen. */
export function cyclePhase(settings: CycleSettingsLite | null, entries: CycleEntryLite[], date: string): PhaseResult {
  if (!settings) return { status: "no_data", lastStart: null };
  if (settings.cycle_type === "hormonal") return { status: "not_applicable", lastStart: null };
  const starts = periodStarts(entries.filter((e) => e.entry_date <= date));
  if (settings.last_period_start && settings.last_period_start <= date) starts.push(settings.last_period_start);
  const all = [...new Set(starts)].sort();
  // Manuell eingetragener Periodenstart, der in eine eingetragene Periode fällt, zählt nicht doppelt
  const merged = all.filter((d, i) => i === 0 || daysBetween(all[i - 1], d) > SAME_PERIOD_GAP);
  const lastStart = merged.at(-1) ?? null;
  if (!lastStart) return { status: "no_data", lastStart: null };
  const periodLength = clamp(Math.round(settings.period_length), PERIOD_LENGTH.min, PERIOD_LENGTH.max);
  const { length: cycleLength, measured } = averageCycleLength(merged, settings.avg_cycle_length);
  const cycleDay = daysBetween(lastStart, date) + 1;
  if (cycleDay > cycleLength + OVERDUE_GRACE) return { status: "overdue", lastStart };
  const { ovulationDay, boundaries } = phaseBoundaries(cycleLength, periodLength);
  return {
    status: "ok", phase: phaseForDay(cycleDay, cycleLength, periodLength), cycleDay, cycleLength, periodLength, ovulationDay,
    lastStart, nextPeriod: addDays(lastStart, cycleLength), measuredCycles: measured, boundaries,
  };
}

export interface CycleAdvice {
  intensity: Intensity;
  /** Vorschlag, die geplanten Gewichte heute um diesen Prozentsatz zu senken (0 = wie geplant). */
  lighterPct: number;
  /** Zusätzliche Kalorien heute (nur Lutealphase und nur, wenn eingeschaltet). */
  kcalDelta: number;
  /** Tagesform hat den Vorschlag verändert. */
  byWellbeing: boolean;
}

/**
 * Allgemeine Orientierung je Phase. Die Tagesform (eingetragenes Wohlbefinden ≤ 2 oder starke Blutung)
 * hat immer Vorrang vor dem Kalender.
 */
export function cycleAdvice(info: PhaseResult, settings: CycleSettingsLite | null, today?: CycleEntryLite | null): CycleAdvice {
  const lowDay = !!today && ((today.wellbeing != null && today.wellbeing <= 2) || today.flow === "heavy");
  const none: CycleAdvice = { intensity: lowDay ? "easy" : "normal", lighterPct: lowDay ? LIGHTER_PCT : 0, kcalDelta: 0, byWellbeing: lowDay };
  if (info.status !== "ok" || !settings) return none;
  const lateLuteal = info.phase === "luteal" && info.cycleDay > info.cycleLength - 5;
  let intensity: Intensity =
    info.phase === "menstrual" ? "easy" : info.phase === "follicular" || info.phase === "ovulatory" ? "push" : "moderate";
  if (lowDay) intensity = "easy";
  const lighterPct = intensity === "easy" || lateLuteal ? LIGHTER_PCT : 0;
  const kcalDelta = settings.adapt_nutrition && info.phase === "luteal" ? clamp(Math.round(settings.luteal_kcal), LUTEAL_KCAL.min, LUTEAL_KCAL.max) : 0;
  return { intensity, lighterPct, kcalDelta, byWellbeing: lowDay };
}

/** Kalorienzuschlag auf die Tagesziele: Kalorien + Zuschlag, Kohlenhydrate tragen ihn (4 kcal/g). */
export function applyCycleKcal<T extends { kcal: number | null; carbs_g: number | null }>(goals: T, delta: number): T {
  if (!delta || goals.kcal == null) return goals;
  return { ...goals, kcal: goals.kcal + delta, carbs_g: goals.carbs_g == null ? null : goals.carbs_g + Math.round(delta / 4) };
}

/** Geplantes Gewicht um pct senken; ab 20 kg auf 2,5 kg, darunter auf 0,5 kg gerundet. */
export function lighterWeight(kg: number | null, pct: number): number | null {
  if (kg == null || !pct) return kg;
  const raw = kg * (1 - pct / 100);
  const step = kg >= 20 ? 2.5 : 0.5;
  const rounded = Math.round(raw / step) * step;
  return Math.max(0, Math.min(kg, Number(rounded.toFixed(2))));
}

export const parseCycleType = (v: unknown): CycleType => (CYCLE_TYPES.includes(v as CycleType) ? (v as CycleType) : "natural");
