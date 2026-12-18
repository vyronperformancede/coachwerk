/**
 * Trainings-Kompass (Runde 2, ohne KI und ohne laufende Kosten).
 * Alles wird aus den eigenen dokumentierten Sätzen berechnet, nur Statistik und Regeln.
 *
 * - Muskel-Balance (M5): Arbeitssätze je Muskelgruppe, Verhältnis Drücken/Ziehen und Vorder-/Rückseite Bein.
 * - Muskelkater-Lernen (M6): Welche Übungen führen bei dir 1–2 Tage später zu Muskelkater?
 * - Beste Trainingszeit (M8): Leistung je Tageszeit im Vergleich zu deinem eigenen Durchschnitt.
 * - Kraft-Prognose (M7): lineare Steigung des geschätzten 1RM, Datum für ein Ziel.
 * - Tagesform-Autopilot (M2): erster Satz heute gegen das letzte Mal.
 * - Beschwerde-Bereiche (Reha-Modus): Übungen, die einen Bereich belasten (grobe Zuordnung über Muskelgruppen).
 */
import { estimate1rm, type SessionRow, type SetRow } from "@/lib/training/analytics";

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs"] as const;
export type Muscle = (typeof MUSCLES)[number];

const isWork = (s: SetRow) => s.completed && s.setType !== "warmup";
const round1 = (n: number) => Math.round(n * 10) / 10;
const DAY = 86_400_000;
const dayOf = (iso: string) => iso.slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ---------------------------------------------------------------- M5 Balance
export type BalanceFinding =
  | { key: "pushPull"; params: { push: number; pull: number } }
  | { key: "pullPush"; params: { push: number; pull: number } }
  | { key: "quadPosterior"; params: { quad: number; post: number } }
  | { key: "neglected"; params: Record<string, never>; muscle: Muscle };

export interface Balance { sets: Record<Muscle, number>; total: number; findings: BalanceFinding[] }

const PUSH: Muscle[] = ["chest", "shoulders", "triceps"];
const PULL: Muscle[] = ["back", "biceps"];

/** Arbeitssätze je Hauptmuskel in einem Zeitraum und auffällige Ungleichgewichte. */
export function muscleBalance(sets: SetRow[]): Balance {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const s of sets) if (isWork(s) && s.muscle && (MUSCLES as readonly string[]).includes(s.muscle)) out[s.muscle as Muscle] += 1;
  const total = Object.values(out).reduce((a, b) => a + b, 0);
  const findings: BalanceFinding[] = [];
  if (total < 20) return { sets: out, total, findings };
  const push = PUSH.reduce((a, m) => a + out[m], 0);
  const pull = PULL.reduce((a, m) => a + out[m], 0);
  if (push >= 6 && push > pull * 1.5) findings.push({ key: "pushPull", params: { push, pull } });
  else if (pull >= 6 && pull > push * 1.5) findings.push({ key: "pullPush", params: { push, pull } });
  const quad = out.quadriceps;
  const post = out.hamstrings + out.glutes;
  if (quad >= 6 && quad > post * 1.5) findings.push({ key: "quadPosterior", params: { quad, post } });
  // Große Muskelgruppen ganz ohne Training
  for (const m of ["back", "chest", "quadriceps", "hamstrings", "glutes", "shoulders"] as Muscle[]) {
    if (out[m] === 0) findings.push({ key: "neglected", params: {}, muscle: m });
  }
  return { sets: out, total, findings };
}

/** Muskel, der zum Ausgleich trainiert werden sollte (für Übungsvorschläge). */
export function balanceTargets(b: Balance): Muscle[] {
  const t = new Set<Muscle>();
  for (const f of b.findings) {
    if (f.key === "pushPull") t.add("back");
    if (f.key === "pullPush") t.add("chest");
    if (f.key === "quadPosterior") t.add("hamstrings");
    if (f.key === "neglected") t.add(f.muscle);
  }
  return [...t].slice(0, 3);
}

// ---------------------------------------------------------------- M6 Muskelkater
export type SorenessLevels = Partial<Record<Muscle, 1 | 2 | 3>>;
export interface SorenessLog { date: string; levels: SorenessLevels }
export interface SorenessByExercise { exerciseId: string; name: string; muscle: Muscle; avg: number; count: number }

/**
 * Lernt aus Muskelkater-Einträgen: Für jede Einheit wird der stärkste Eintrag 1–2 Tage danach
 * für den Hauptmuskel der Übung gezählt (0, wenn an diesen Tagen nichts für diesen Muskel eingetragen war,
 * aber an einem der Tage überhaupt ein Eintrag existiert). Nur Übungen mit mindestens 2 Messungen.
 */
export function sorenessByExercise(sets: SetRow[], logs: SorenessLog[]): SorenessByExercise[] {
  const byDate = new Map(logs.map((l) => [l.date, l.levels]));
  const seen = new Set<string>();
  const acc = new Map<string, { name: string; muscle: Muscle; sum: number; n: number }>();
  for (const s of sets) {
    if (!isWork(s) || !s.exerciseId || !s.muscle || !(MUSCLES as readonly string[]).includes(s.muscle)) continue;
    const key = `${s.sessionId}:${s.exerciseId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const d = dayOf(s.startedAt);
    const after = [byDate.get(addDays(d, 1)), byDate.get(addDays(d, 2))].filter(Boolean) as SorenessLevels[];
    if (!after.length) continue;
    const level = Math.max(0, ...after.map((l) => l[s.muscle as Muscle] ?? 0));
    const a = acc.get(s.exerciseId) ?? { name: s.exerciseName, muscle: s.muscle as Muscle, sum: 0, n: 0 };
    a.sum += level; a.n += 1;
    acc.set(s.exerciseId, a);
  }
  return [...acc.entries()].filter(([, a]) => a.n >= 2)
    .map(([exerciseId, a]) => ({ exerciseId, name: a.name, muscle: a.muscle, avg: round1(a.sum / a.n), count: a.n }))
    .sort((a, b) => b.avg - a.avg);
}

/** Muskeln mit deutlichem Muskelkater (Stärke ≥ 2) an einem Tag. */
export function soreMuscles(levels: SorenessLevels | null | undefined): Muscle[] {
  return Object.entries(levels ?? {}).filter(([, v]) => (v ?? 0) >= 2).map(([m]) => m as Muscle);
}

// ---------------------------------------------------------------- M8 Beste Trainingszeit
export const SLOTS = ["morning", "midday", "afternoon", "evening"] as const;
export type Slot = (typeof SLOTS)[number];

export function slotOf(hour: number): Slot {
  if (hour < 11) return "morning";
  if (hour < 14) return "midday";
  if (hour < 18) return "afternoon";
  return "evening";
}

export interface SlotStat { slot: Slot; sessions: number; index: number }

/**
 * Leistung je Tageszeit: Pro Einheit der Mittelwert aus (bestes 1RM der Übung in der Einheit ÷ Median der Übung),
 * dann Mittel je Tageszeit (100 = dein Durchschnitt). Tageszeit nach der angegebenen Zeitzone.
 */
export function bestTrainingTime(sessions: SessionRow[], sets: SetRow[], timeZone = "Europe/Berlin"): { slots: SlotStat[]; best: Slot | null; diff: number } {
  const best = new Map<string, Map<string, number>>(); // session -> exercise -> e1rm
  for (const s of sets) {
    if (!isWork(s) || !s.exerciseId) continue;
    const e = estimate1rm(s.weightKg, s.reps);
    if (e == null) continue;
    const m = best.get(s.sessionId) ?? new Map<string, number>();
    m.set(s.exerciseId, Math.max(m.get(s.exerciseId) ?? 0, e));
    best.set(s.sessionId, m);
  }
  const perEx = new Map<string, number[]>();
  for (const m of best.values()) for (const [ex, v] of m) perEx.set(ex, [...(perEx.get(ex) ?? []), v]);
  const median = new Map<string, number>();
  for (const [ex, vs] of perEx) {
    if (vs.length < 3) continue;
    const s = [...vs].sort((a, b) => a - b);
    median.set(ex, s[Math.floor(s.length / 2)]);
  }
  const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone });
  const bySlot = new Map<Slot, number[]>();
  for (const sess of sessions) {
    const m = best.get(sess.id);
    if (!m) continue;
    const ratios = [...m.entries()].filter(([ex]) => median.has(ex)).map(([ex, v]) => v / median.get(ex)!);
    if (!ratios.length) continue;
    const slot = slotOf(Number(hourFmt.format(new Date(sess.startedAt))));
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), ratios.reduce((a, b) => a + b, 0) / ratios.length]);
  }
  const slots = SLOTS.map((slot) => {
    const v = bySlot.get(slot) ?? [];
    return { slot, sessions: v.length, index: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1000) / 10 : 0 };
  });
  const valid = slots.filter((s) => s.sessions >= 3);
  if (valid.length < 2) return { slots, best: null, diff: 0 };
  const sorted = [...valid].sort((a, b) => b.index - a.index);
  const diff = round1(sorted[0].index - sorted[sorted.length - 1].index);
  return { slots, best: diff >= 2 ? sorted[0].slot : null, diff };
}

// ---------------------------------------------------------------- M7 Kraft-Prognose
export interface StrengthPoint { date: string; e1rm: number }

/** Bestes geschätztes 1RM je Einheit für eine Übung. */
export function strengthPoints(sets: SetRow[], exerciseId: string): StrengthPoint[] {
  const by = new Map<string, StrengthPoint>();
  for (const s of sets) {
    if (!isWork(s) || s.exerciseId !== exerciseId) continue;
    const e = estimate1rm(s.weightKg, s.reps);
    if (e == null) continue;
    const p = by.get(s.sessionId);
    if (!p || e > p.e1rm) by.set(s.sessionId, { date: dayOf(s.startedAt), e1rm: e });
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type Forecast =
  | { kind: "reached"; current: number }
  | { kind: "date"; current: number; date: string; perWeek: number }
  | { kind: "flat"; current: number }
  | { kind: "tooFew" };

/** Lineare Regression über die letzten 12 Wochen; Prognose höchstens 1 Jahr voraus. */
export function strengthForecast(points: StrengthPoint[], target: number, today: string): Forecast {
  const from = addDays(today, -84);
  const pts = points.filter((p) => p.date >= from);
  if (pts.length < 4) return { kind: "tooFew" };
  const t0 = Date.parse(`${pts[0].date}T12:00:00Z`);
  const xs = pts.map((p) => (Date.parse(`${p.date}T12:00:00Z`) - t0) / DAY);
  const ys = pts.map((p) => p.e1rm);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (sxx === 0) return { kind: "tooFew" };
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx;
  const xToday = (Date.parse(`${today}T12:00:00Z`) - t0) / DAY;
  const current = round1(Math.max(...ys.slice(-3), my + slope * (xToday - mx)));
  if (current >= target) return { kind: "reached", current };
  if (slope <= 0.005) return { kind: "flat", current };
  const days = Math.ceil((target - current) / slope);
  if (days > 365) return { kind: "flat", current };
  return { kind: "date", current, date: addDays(today, days), perWeek: round1(slope * 7) };
}

// ---------------------------------------------------------------- M2 Tagesform-Autopilot
export interface DayForm { factor: number; percent: number }

/**
 * Vergleicht den ersten Arbeitssatz heute mit dem ersten Arbeitssatz beim letzten Mal (geschätztes 1RM).
 * Unter 3 % Unterschied: kein Vorschlag. Der Faktor ist auf ±10 % begrenzt.
 */
export function dayForm(today: { weight: number | null; reps: number | null }, last: { weight: number | null; reps: number | null } | undefined): DayForm | null {
  if (!last) return null;
  const a = estimate1rm(today.weight, today.reps);
  const b = estimate1rm(last.weight, last.reps);
  if (a == null || b == null || b <= 0) return null;
  const f = Math.min(1.1, Math.max(0.9, a / b));
  const percent = Math.round((f - 1) * 100);
  if (Math.abs(percent) < 3) return null;
  return { factor: f, percent };
}

/** Angepasstes Gewicht, auf 1,25-kg-Schritte gerundet (nie unter 0). */
export function adjustWeight(weight: number, factor: number): number {
  return Math.max(0, Math.round((weight * factor) / 1.25) * 1.25);
}

// ---------------------------------------------------------------- Reha-Modus
export const LIMIT_AREAS = ["knee", "shoulder", "lower_back", "hip", "elbow", "wrist", "neck", "ankle"] as const;
export type LimitArea = (typeof LIMIT_AREAS)[number];

/** Grobe Zuordnung Bereich -> belastete Muskelgruppen (Haupt- oder Nebenmuskel). Kein medizinischer Befund. */
export const AREA_MUSCLES: Record<LimitArea, string[]> = {
  knee: ["quadriceps", "hamstrings"],
  shoulder: ["shoulders", "chest"],
  lower_back: ["back", "hamstrings", "full_body"],
  hip: ["glutes", "hamstrings"],
  elbow: ["biceps", "triceps", "forearms"],
  wrist: ["forearms"],
  neck: ["shoulders"],
  ankle: ["calves", "cardio"],
};

/** Welche der eigenen Beschwerde-Bereiche eine Übung belastet. */
export function limitHits(areas: readonly string[], primary: string | null, secondary: readonly string[] = []): LimitArea[] {
  const muscles = [primary, ...secondary].filter(Boolean) as string[];
  return (areas.filter((a) => (LIMIT_AREAS as readonly string[]).includes(a)) as LimitArea[])
    .filter((a) => AREA_MUSCLES[a].some((m) => muscles.includes(m)));
}
