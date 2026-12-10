/**
 * Trainingsstatistiken und nachvollziehbare Progressionsvorschläge.
 *
 * Grundsätze:
 * - Nur aus dokumentierten Sätzen (abgeschlossen, keine Aufwärmsätze) – keine geschätzten physiologischen Werte.
 * - Geschätztes 1RM nach Epley (Gewicht × (1 + Wdh./30)), nur für 1–12 Wiederholungen – identisch mit
 *   `public.estimate_1rm` in der Datenbank.
 * - Vorschläge sind Vorschläge: Sie werden nie automatisch angewendet, sondern vom Coach geprüft und freigegeben.
 *   Erhöhungen sind auf höchstens 10 % des bisherigen Gewichts begrenzt.
 */

export interface SetRow {
  sessionId: string;
  /** Startzeit der Einheit (ISO) */
  startedAt: string;
  exerciseId: string | null;
  exerciseName: string;
  muscle: string | null;
  setType: string;
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  completed: boolean;
}

export interface SessionRow {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  pausedSeconds: number;
  perceivedExertion: number | null;
  status: string;
}

export function estimate1rm(weight: number | null, reps: number | null): number | null {
  if (weight == null || reps == null || reps < 1 || reps > 12 || weight <= 0) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

const isWork = (s: SetRow) => s.completed && s.setType !== "warmup";
const round1 = (n: number) => Math.round(n * 10) / 10;

/** ISO-Woche als „JJJJ-Www“ (Montag als Wochenbeginn). */
export function isoWeek(dateIso: string): string {
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export interface TrainingStats {
  sessions: number;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: number;
  totalMinutes: number;
  avgMinutes: number | null;
  avgExertion: number | null;
  avgRpe: number | null;
  perWeek: { week: string; sessions: number; sets: number; volumeKg: number }[];
  byMuscle: { muscle: string; sets: number; volumeKg: number }[];
  /** Ø Intensität je Woche: mittleres e1RM-Verhältnis zum besten e1RM der jeweiligen Übung (0–1). */
  intensity: { week: string; avgRelative: number }[];
  records: { exerciseId: string; name: string; bestE1rm: number | null; maxWeight: number | null; maxRepsAtWeight: { weight: number; reps: number } | null; maxReps: number | null }[];
}

export function sessionMinutes(s: SessionRow): number | null {
  if (!s.finishedAt) return null;
  const ms = new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime() - s.pausedSeconds * 1000;
  return ms > 0 ? Math.round(ms / 60000) : null;
}

export function computeStats(sessions: SessionRow[], sets: SetRow[]): TrainingStats {
  const done = sessions.filter((s) => s.status === "completed");
  const doneIds = new Set(done.map((s) => s.id));
  const work = sets.filter((s) => isWork(s) && doneIds.has(s.sessionId));
  const minutes = done.map(sessionMinutes).filter((m): m is number => m != null);
  const exertion = done.map((s) => s.perceivedExertion).filter((x): x is number => x != null);
  const rpes = work.map((s) => s.rpe).filter((x): x is number => x != null);
  const vol = (s: SetRow) => (s.weightKg ?? 0) * (s.reps ?? 0);

  const weeks = new Map<string, { sessions: Set<string>; sets: number; volumeKg: number }>();
  for (const s of done) weeks.set(isoWeek(s.startedAt), weeks.get(isoWeek(s.startedAt)) ?? { sessions: new Set(), sets: 0, volumeKg: 0 });
  for (const s of done) weeks.get(isoWeek(s.startedAt))!.sessions.add(s.id);
  for (const s of work) {
    const w = weeks.get(isoWeek(s.startedAt));
    if (w) { w.sets += 1; w.volumeKg += vol(s); }
  }

  const muscles = new Map<string, { sets: number; volumeKg: number }>();
  for (const s of work) {
    const k = s.muscle ?? "other";
    const m = muscles.get(k) ?? { sets: 0, volumeKg: 0 };
    m.sets += 1; m.volumeKg += vol(s);
    muscles.set(k, m);
  }

  const recs = new Map<string, TrainingStats["records"][number]>();
  for (const s of work) {
    if (!s.exerciseId) continue;
    const r = recs.get(s.exerciseId) ?? { exerciseId: s.exerciseId, name: s.exerciseName, bestE1rm: null, maxWeight: null, maxRepsAtWeight: null, maxReps: null };
    const e = estimate1rm(s.weightKg, s.reps);
    if (e != null && (r.bestE1rm == null || e > r.bestE1rm)) r.bestE1rm = e;
    if (s.weightKg != null && s.weightKg > 0 && (s.reps ?? 0) > 0) {
      if (r.maxWeight == null || s.weightKg > r.maxWeight) { r.maxWeight = s.weightKg; r.maxRepsAtWeight = { weight: s.weightKg, reps: s.reps! }; }
      else if (s.weightKg === r.maxWeight && r.maxRepsAtWeight && s.reps! > r.maxRepsAtWeight.reps) r.maxRepsAtWeight = { weight: s.weightKg, reps: s.reps! };
    }
    if (s.reps != null && (r.maxReps == null || s.reps > r.maxReps)) r.maxReps = s.reps;
    recs.set(s.exerciseId, r);
  }

  const intensityWeeks = new Map<string, number[]>();
  for (const s of work) {
    if (!s.exerciseId) continue;
    const best = recs.get(s.exerciseId)?.bestE1rm;
    const e = estimate1rm(s.weightKg, s.reps);
    if (!best || e == null) continue;
    const k = isoWeek(s.startedAt);
    intensityWeeks.set(k, [...(intensityWeeks.get(k) ?? []), e / best]);
  }

  return {
    sessions: done.length,
    totalSets: work.length,
    totalReps: work.reduce((a, s) => a + (s.reps ?? 0), 0),
    totalVolumeKg: Math.round(work.reduce((a, s) => a + vol(s), 0)),
    totalMinutes: minutes.reduce((a, m) => a + m, 0),
    avgMinutes: minutes.length ? Math.round(minutes.reduce((a, m) => a + m, 0) / minutes.length) : null,
    avgExertion: exertion.length ? round1(exertion.reduce((a, x) => a + x, 0) / exertion.length) : null,
    avgRpe: rpes.length ? round1(rpes.reduce((a, x) => a + x, 0) / rpes.length) : null,
    perWeek: [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([week, w]) => ({ week, sessions: w.sessions.size, sets: w.sets, volumeKg: Math.round(w.volumeKg) })),
    byMuscle: [...muscles.entries()].map(([muscle, m]) => ({ muscle, sets: m.sets, volumeKg: Math.round(m.volumeKg) }))
      .sort((a, b) => b.sets - a.sets),
    intensity: [...intensityWeeks.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([week, xs]) => ({ week, avgRelative: Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 1000) / 1000 })),
    records: [...recs.values()].sort((a, b) => (b.bestE1rm ?? 0) - (a.bestE1rm ?? 0)),
  };
}

/** Übungshistorie: je Einheit bestes e1RM, Top-Satz, Arbeitssätze und Volumen. */
export interface ExerciseSession {
  sessionId: string;
  date: string;
  sets: { weightKg: number | null; reps: number | null; rpe: number | null; rir: number | null }[];
  bestE1rm: number | null;
  topWeight: number | null;
  volumeKg: number;
}

export function exerciseHistory(sets: SetRow[], exerciseId: string): ExerciseSession[] {
  const by = new Map<string, ExerciseSession>();
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || !isWork(s)) continue;
    const h = by.get(s.sessionId) ?? { sessionId: s.sessionId, date: s.startedAt, sets: [], bestE1rm: null, topWeight: null, volumeKg: 0 };
    h.sets.push({ weightKg: s.weightKg, reps: s.reps, rpe: s.rpe, rir: s.rir });
    const e = estimate1rm(s.weightKg, s.reps);
    if (e != null && (h.bestE1rm == null || e > h.bestE1rm)) h.bestE1rm = e;
    if (s.weightKg != null && (h.topWeight == null || s.weightKg > h.topWeight)) h.topWeight = s.weightKg;
    h.volumeKg += (s.weightKg ?? 0) * (s.reps ?? 0);
    by.set(s.sessionId, h);
  }
  return [...by.values()].map((h) => ({ ...h, volumeKg: Math.round(h.volumeKg) })).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Autoregulation
// ---------------------------------------------------------------------------

export const PROGRESSION_METHODS = ["double", "reps", "weight", "rir", "rpe"] as const;
export type ProgressionMethod = (typeof PROGRESSION_METHODS)[number];

export interface ProgressionRule {
  method: ProgressionMethod;
  /** Gewichtsschritt in kg (z. B. 2,5) */
  incrementKg: number;
  /** Wiederholungsschritt bei wiederholungsbasierter Progression */
  repStep: number;
  /** Anzahl Einheiten ohne neues Bestwert-e1RM, ab der ein Plateau gemeldet wird */
  plateauSessions: number;
  /** Gewichtsreduktion für Deload-Vorschläge in Prozent */
  deloadPercent: number;
}

export const DEFAULT_RULE: ProgressionRule = { method: "double", incrementKg: 2.5, repStep: 1, plateauSessions: 4, deloadPercent: 10 };

export interface PlannedExercise {
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  weightKg: number | null;
  rpe: number | null;
  rir: number | null;
}

export type SuggestionKind = "increase_weight" | "increase_reps" | "decrease_weight" | "hold" | "deload" | "no_data";

export interface Suggestion {
  kind: SuggestionKind;
  /** Übersetzungsschlüssel-Suffix unter training.autoreg.reason.* */
  reason: string;
  params: Record<string, string | number>;
  /** Vorgeschlagene neue Vorgabe; null = keine Änderung */
  after: { weightKg: number | null; repsMin: number | null; repsMax: number | null } | null;
  plateau: boolean;
}

/** Sicherheitsgrenze: höchstens 10 % Gewichtserhöhung je Schritt, auf 0,5 kg gerundet. */
export function cappedIncrease(weight: number, increment: number): number {
  const step = Math.min(increment, Math.max(0.5, weight * 0.1));
  return Math.round((weight + step) * 2) / 2;
}

function avg(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
}

/**
 * Vorschlag für die nächste Einheit aus den dokumentierten Einheiten (älteste zuerst).
 * Nutzt nur die zuletzt dokumentierte Einheit für die Progression und die gesamte Historie für die Plateau-Erkennung.
 */
export function suggestProgression(plan: PlannedExercise, history: ExerciseSession[], rule: ProgressionRule): Suggestion {
  const last = history.at(-1);
  if (!last || !last.sets.length) return { kind: "no_data", reason: "noData", params: {}, after: null, plateau: false };

  const weights = last.sets.map((s) => s.weightKg).filter((w): w is number => w != null && w > 0);
  const workingWeight = weights.length ? Math.max(...weights) : plan.weightKg;
  const atWeight = last.sets.filter((s) => workingWeight == null || s.weightKg === workingWeight);
  const repsDone = atWeight.map((s) => s.reps ?? 0);
  const minReps = repsDone.length ? Math.min(...repsDone) : 0;
  const plannedSets = plan.sets;
  const allSetsDone = atWeight.length >= plannedSets;
  const target = plan.repsMax ?? plan.repsMin;
  const low = plan.repsMin ?? plan.repsMax;

  // Plateau: keine Verbesserung des besten e1RM in den letzten n Einheiten gegenüber allen Einheiten davor
  let plateau = false;
  const n = rule.plateauSessions;
  if (history.length > n) {
    const before = history.slice(0, -n).map((h) => h.bestE1rm ?? 0);
    const recent = history.slice(-n).map((h) => h.bestE1rm ?? 0);
    plateau = Math.max(...before) > 0 && Math.max(...recent) <= Math.max(...before);
  }
  if (plateau && workingWeight != null) {
    const w = Math.round(workingWeight * (1 - rule.deloadPercent / 100) * 2) / 2;
    return { kind: "deload", reason: "plateau", params: { sessions: n, percent: rule.deloadPercent, weight: w }, after: { weightKg: w, repsMin: plan.repsMin, repsMax: plan.repsMax }, plateau };
  }

  const keep = { weightKg: workingWeight ?? null, repsMin: plan.repsMin, repsMax: plan.repsMax };
  const hold = (reason: string, params: Record<string, string | number> = {}): Suggestion => ({ kind: "hold", reason, params, after: null, plateau });

  switch (rule.method) {
    case "double": {
      if (workingWeight == null || target == null || low == null) return hold("missingPlan");
      if (allSetsDone && minReps >= target) {
        const w = cappedIncrease(workingWeight, rule.incrementKg);
        return { kind: "increase_weight", reason: "doubleTop", params: { reps: target, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      return hold("doubleBelowTop", { reps: target });
    }
    case "reps": {
      if (target == null || low == null) return hold("missingPlan");
      if (allSetsDone && minReps >= target) {
        const after = { ...keep, repsMin: low + rule.repStep, repsMax: target + rule.repStep };
        return { kind: "increase_reps", reason: "repsReached", params: { reps: target, step: rule.repStep }, after, plateau };
      }
      return hold("repsBelow", { reps: target });
    }
    case "weight": {
      if (workingWeight == null || low == null) return hold("missingPlan");
      if (allSetsDone && minReps >= low) {
        const w = cappedIncrease(workingWeight, rule.incrementKg);
        return { kind: "increase_weight", reason: "weightReached", params: { reps: low, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      return hold("weightBelow", { reps: low });
    }
    case "rir": {
      const avgRir = avg(last.sets.map((s) => s.rir).filter((x): x is number => x != null));
      if (plan.rir == null || avgRir == null || workingWeight == null) return hold("missingRir");
      if (avgRir >= plan.rir + 1.5 && allSetsDone) {
        const w = cappedIncrease(workingWeight, rule.incrementKg);
        return { kind: "increase_weight", reason: "rirHigh", params: { actual: round1(avgRir), target: plan.rir, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      if (avgRir <= plan.rir - 1.5) {
        const w = Math.max(0, Math.round((workingWeight - rule.incrementKg) * 2) / 2);
        return { kind: "decrease_weight", reason: "rirLow", params: { actual: round1(avgRir), target: plan.rir, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      return hold("rirOnTarget", { actual: round1(avgRir), target: plan.rir });
    }
    case "rpe": {
      const avgRpe = avg(last.sets.map((s) => s.rpe).filter((x): x is number => x != null));
      if (plan.rpe == null || avgRpe == null || workingWeight == null) return hold("missingRpe");
      if (avgRpe <= plan.rpe - 1.5 && allSetsDone) {
        const w = cappedIncrease(workingWeight, rule.incrementKg);
        return { kind: "increase_weight", reason: "rpeLow", params: { actual: round1(avgRpe), target: plan.rpe, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      if (avgRpe >= plan.rpe + 1.5) {
        const w = Math.max(0, Math.round((workingWeight - rule.incrementKg) * 2) / 2);
        return { kind: "decrease_weight", reason: "rpeHigh", params: { actual: round1(avgRpe), target: plan.rpe, weight: w }, after: { ...keep, weightKg: w }, plateau };
      }
      return hold("rpeOnTarget", { actual: round1(avgRpe), target: plan.rpe });
    }
  }
}

/** Soll-Ist-Vergleich einer Einheit: geplante vs. dokumentierte Arbeitssätze, Wiederholungen und Gewicht. */
export function plannedVsActual(plan: PlannedExercise, session: ExerciseSession | undefined) {
  const sets = session?.sets ?? [];
  const reps = sets.map((s) => s.reps ?? 0);
  const weights = sets.map((s) => s.weightKg).filter((w): w is number => w != null);
  return {
    plannedSets: plan.sets,
    doneSets: sets.length,
    plannedReps: plan.repsMin != null && plan.repsMax != null && plan.repsMin !== plan.repsMax ? `${plan.repsMin}–${plan.repsMax}` : String(plan.repsMax ?? plan.repsMin ?? "–"),
    avgReps: reps.length ? round1(reps.reduce((a, r) => a + r, 0) / reps.length) : null,
    plannedWeight: plan.weightKg,
    topWeight: weights.length ? Math.max(...weights) : null,
  };
}

/** Vergleich zweier Zeiträume (Trainingsblöcke). Differenzen relativ zu Block A. */
export function compareBlocks(a: TrainingStats, b: TrainingStats) {
  const pct = (x: number, y: number) => (x > 0 ? Math.round(((y - x) / x) * 1000) / 10 : null);
  return {
    sessions: { a: a.sessions, b: b.sessions, diffPct: pct(a.sessions, b.sessions) },
    sets: { a: a.totalSets, b: b.totalSets, diffPct: pct(a.totalSets, b.totalSets) },
    volumeKg: { a: a.totalVolumeKg, b: b.totalVolumeKg, diffPct: pct(a.totalVolumeKg, b.totalVolumeKg) },
    avgMinutes: { a: a.avgMinutes, b: b.avgMinutes },
    avgRpe: { a: a.avgRpe, b: b.avgRpe },
  };
}
