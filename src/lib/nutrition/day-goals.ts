/**
 * Tagesziele mit Trainings-/Ruhetag-Unterscheidung (Carb Cycling), Fasten- und Supplement-Hilfen.
 * Reine Funktionen (Server und Client), damit sie ohne Datenbank getestet werden können.
 */

export type DayType = "training" | "rest";

export interface GoalSettings {
  kcal_goal: number | null; protein_goal_g: number | null; carbs_goal_g: number | null; fat_goal_g: number | null;
  rest_kcal_goal: number | null; rest_protein_goal_g: number | null; rest_carbs_goal_g: number | null; rest_fat_goal_g: number | null;
  training_weekdays: number[];
}

export interface ResolvedGoals { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; dayType: DayType | null }

/** Gibt es eigene Ruhetag-Ziele? Nur dann unterscheidet das Tagebuch zwischen Trainings- und Ruhetag. */
export const hasRestGoals = (s: Partial<GoalSettings> | null | undefined): boolean =>
  !!s && [s.rest_kcal_goal, s.rest_protein_goal_g, s.rest_carbs_goal_g, s.rest_fat_goal_g].some((v) => v !== null && v !== undefined);

/** Trainingstag = geplanter Wochentag (0 = Montag) oder ein protokolliertes Training an diesem Tag. */
export const dayTypeFor = (weekday: number, plannedWeekdays: number[], trainedThatDay: boolean): DayType =>
  trainedThatDay || plannedWeekdays.includes(weekday) ? "training" : "rest";

/** Eigene Ziele für einen Tag; ein leeres Ruhetag-Feld übernimmt den Wert des Trainingstags. */
export function goalsForDay(s: GoalSettings | null | undefined, weekday: number, trainedThatDay: boolean): ResolvedGoals {
  if (!s) return { kcal: null, protein_g: null, carbs_g: null, fat_g: null, dayType: null };
  if (!hasRestGoals(s)) return { kcal: s.kcal_goal, protein_g: s.protein_goal_g, carbs_g: s.carbs_goal_g, fat_g: s.fat_goal_g, dayType: null };
  const type = dayTypeFor(weekday, s.training_weekdays ?? [], trainedThatDay);
  if (type === "training") return { kcal: s.kcal_goal, protein_g: s.protein_goal_g, carbs_g: s.carbs_goal_g, fat_g: s.fat_goal_g, dayType: type };
  return {
    kcal: s.rest_kcal_goal ?? s.kcal_goal, protein_g: s.rest_protein_goal_g ?? s.protein_goal_g,
    carbs_g: s.rest_carbs_goal_g ?? s.carbs_goal_g, fat_g: s.rest_fat_goal_g ?? s.fat_goal_g, dayType: type,
  };
}

/** Kalorien aus Makros (4/4/9) – zur Plausibilitätsanzeige im Zielformular. */
export const kcalFromMacros = (p: number | null, c: number | null, f: number | null): number | null =>
  p === null && c === null && f === null ? null : Math.round((p ?? 0) * 4 + (c ?? 0) * 4 + (f ?? 0) * 9);

/** Erlaubte Wunschraten für das adaptive Ziel (kg pro Woche) und ihre Übersetzungsschlüssel. */
export const WEEKLY_RATES = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5] as const;
export const rateKey = (r: number): string => (r < 0 ? `m${Math.round(-r * 100)}` : r > 0 ? `p${Math.round(r * 100)}` : "z0");

// ---------------------------------------------------------------------------
// Fasten
// ---------------------------------------------------------------------------
export const FASTING_PROTOCOLS = [12, 14, 16, 18, 20, 24] as const;

export interface FastingProgress { elapsedMs: number; targetMs: number; remainingMs: number; pct: number; reached: boolean }

export function fastingProgress(startedAt: string | Date, targetHours: number, now: number): FastingProgress {
  const start = new Date(startedAt).getTime();
  const elapsedMs = Math.max(0, now - start);
  const targetMs = targetHours * 3_600_000;
  return { elapsedMs, targetMs, remainingMs: Math.max(0, targetMs - elapsedMs), pct: Math.min(1, elapsedMs / targetMs), reached: elapsedMs >= targetMs };
}

/** Dauer als „hh:mm:ss“ (Stunden können über 24 liegen). */
export function formatDuration(ms: number, withSeconds = true): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return withSeconds ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}`;
}

/** Abgeschlossene Fasten in Folge, die das Ziel erreicht haben (neueste zuerst übergeben). */
export function fastingStreak(sessions: { started_at: string; ended_at: string | null; target_hours: number }[]): number {
  let n = 0;
  for (const s of sessions) {
    if (!s.ended_at) continue;
    if (new Date(s.ended_at).getTime() - new Date(s.started_at).getTime() >= s.target_hours * 3_600_000) n += 1;
    else break;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Supplements
// ---------------------------------------------------------------------------
export const SUPPLEMENT_TIMINGS = ["morning", "noon", "evening", "bedtime", "pre_workout", "post_workout"] as const;
export type SupplementTiming = (typeof SUPPLEMENT_TIMINGS)[number];

/** Ist ein Supplement an diesem Wochentag fällig? Leere Liste = täglich. */
export const supplementDue = (weekdays: number[], weekday: number): boolean => weekdays.length === 0 || weekdays.includes(weekday);

/** Einnahmetreue über einen Zeitraum: genommene / fällige Einnahmen. */
export function supplementAdherence(
  items: { id: string; weekdays: number[]; created_at: string }[],
  intakes: { item_id: string; intake_date: string }[],
  days: { date: string; weekday: number }[],
): { due: number; taken: number; pct: number | null } {
  const taken = new Set(intakes.map((i) => `${i.item_id}:${i.intake_date}`));
  let due = 0; let hit = 0;
  for (const d of days) for (const it of items) {
    if (it.created_at.slice(0, 10) > d.date || !supplementDue(it.weekdays, d.weekday)) continue;
    due += 1;
    if (taken.has(`${it.id}:${d.date}`)) hit += 1;
  }
  return { due, taken: hit, pct: due ? Math.round((hit / due) * 100) : null };
}
