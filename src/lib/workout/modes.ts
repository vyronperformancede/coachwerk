import type { TrackerCircuit, TrackerExercise } from "./tracker-model";

/* -------------------------------------------------------------------------
 * Trainings-Modi ohne KI: 15-Minuten-Version, Comeback nach Pause, Reise-Modus
 * und „Gegen mein früheres Ich“ (Vergleich mit dem eigenen Stand vor Wochen).
 * ----------------------------------------------------------------------- */

const DAY = 86_400_000;

// ---------- N6: 15-Minuten-Notfallknopf ----------
export const SHORT_MAX_EXERCISES = 3;
export const SHORT_MAX_SETS = 2;
export const SHORT_MAX_REST = 60;

/** Kürzt einen Trainingstag auf ca. 15 Minuten: 3 Übungen, je 2 Arbeitssätze, keine Aufwärmsätze, max. 60 s Pause. */
export function shortWorkout(exercises: TrackerExercise[], circuits: TrackerCircuit[]): { exercises: TrackerExercise[]; circuits: TrackerCircuit[] } {
  const inCircuit = (e: TrackerExercise) => !!e.group_key && circuits.some((c) => c.key === e.group_key);
  const straight = exercises.filter((e) => !inCircuit(e));
  if (straight.length) {
    return {
      circuits: [],
      exercises: straight.slice(0, SHORT_MAX_EXERCISES).map((e) => ({
        ...e,
        group_key: "",
        rest_seconds: Math.min(e.rest_seconds ?? SHORT_MAX_REST, SHORT_MAX_REST),
        sets: e.sets.filter((s) => s.set_type !== "warmup").slice(0, SHORT_MAX_SETS),
      })),
    };
  }
  // Nur Zirkel: erster Zirkel mit höchstens 2 Runden
  const first = circuits[0];
  if (!first) return { exercises: [], circuits: [] };
  const rounds = Math.min(first.rounds, SHORT_MAX_SETS);
  return {
    circuits: [{ ...first, rounds }],
    exercises: exercises.filter((e) => e.group_key === first.key).map((e) => ({ ...e, sets: e.sets.slice(0, first.mode === "amrap" ? 1 : rounds) })),
  };
}

// ---------- N5: Comeback-Plan nach Pause ----------
export const COMEBACK_MIN_PAUSE_DAYS = 14;
export const COMEBACK_WINDOW_DAYS = 14;
/** Gewichtsreduktion je Training nach der Pause (1. Training −30 %, dann −20 %, …) */
export const COMEBACK_STEPS = [30, 20, 20, 10, 10] as const;

export interface ComebackState {
  /** Länge der Pause in Tagen */
  pauseDays: number;
  /** Trainings seit dem Wiedereinstieg (0 = das nächste ist das erste) */
  done: number;
  /** Reduktion für das nächste Training in Prozent */
  pct: number;
  /** Anzahl Trainings im Plan */
  total: number;
}

/**
 * Erkennt eine Trainingspause von mind. 14 Tagen und liefert die Stufe für das nächste Training.
 * `finished` = Abschlusszeitpunkte abgeschlossener Trainings (beliebige Reihenfolge).
 * Ohne Training vor der Pause (neue Nutzer) gibt es keinen Comeback-Plan.
 */
export function comebackState(finished: (string | Date)[], now: Date = new Date()): ComebackState | null {
  const times = finished.map((d) => new Date(d).getTime()).filter((x) => Number.isFinite(x) && x <= now.getTime()).sort((a, b) => b - a);
  if (!times.length) return null;
  const gap = COMEBACK_MIN_PAUSE_DAYS * DAY;
  // Pause bis heute: das nächste Training ist das erste nach der Pause
  if (now.getTime() - times[0] >= gap) {
    return { pauseDays: Math.floor((now.getTime() - times[0]) / DAY), done: 0, pct: COMEBACK_STEPS[0], total: COMEBACK_STEPS.length };
  }
  for (let i = 0; i < times.length - 1; i++) {
    if (times[i] - times[i + 1] < gap) continue;
    // times[0..i] liegen nach der Pause; Wiedereinstieg = times[i]
    const done = i + 1;
    if (done >= COMEBACK_STEPS.length || now.getTime() - times[i] > COMEBACK_WINDOW_DAYS * DAY) return null;
    return { pauseDays: Math.floor((times[i] - times[i + 1]) / DAY), done, pct: COMEBACK_STEPS[done], total: COMEBACK_STEPS.length };
  }
  return null;
}

// ---------- N7: Reise-/Hotel-Modus ----------
export const TRAVEL_EQUIPMENT = ["bodyweight", "dumbbell", "band", "kettlebell", "trx", "machine", "cable", "barbell", "smith_machine"] as const;
export type TravelEquipment = (typeof TRAVEL_EQUIPMENT)[number];
export const DEFAULT_TRAVEL: TravelEquipment[] = ["bodyweight", "dumbbell", "band"];

/** Liest die Geräteliste aus der URL (Körpergewicht ist immer dabei). */
export function parseTravelEquipment(v: unknown): TravelEquipment[] | null {
  if (typeof v !== "string" || !v) return null;
  const list = v.split(",").filter((x): x is TravelEquipment => (TRAVEL_EQUIPMENT as readonly string[]).includes(x));
  return list.length ? [...new Set<TravelEquipment>(["bodyweight", ...list])] : null;
}

export interface SwapCandidate { id: string; primary_muscle: string; equipment: string; difficulty: number; measure: string; name: string }

/**
 * Sucht für eine Übung, deren Gerät fehlt, die passendste Bibliotheksübung:
 * gleicher Hauptmuskel, verfügbares Gerät, ähnliche Schwierigkeit, gleiche Messart bevorzugt.
 */
export function pickTravelSwap(
  ex: { id: string; primary_muscle: string; equipment: string; difficulty: number; measure: string },
  available: readonly string[],
  candidates: SwapCandidate[],
): SwapCandidate | null {
  if (available.includes(ex.equipment)) return null;
  const pool = candidates.filter((c) => c.id !== ex.id && c.primary_muscle === ex.primary_muscle && available.includes(c.equipment));
  if (!pool.length) return null;
  const score = (c: SwapCandidate) => Math.abs(c.difficulty - ex.difficulty) * 2 + (c.measure === ex.measure ? 0 : 3) + (c.equipment === "bodyweight" ? 1 : 0);
  return [...pool].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))[0];
}

// ---------- N3: Gegen mein früheres Ich ----------
export const GHOST_WEEKS = [4, 8, 12] as const;
export type GhostWeeks = (typeof GHOST_WEEKS)[number];

export interface GhostSet { weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null }

/** Leistungswert eines Satzes: Gewicht × Wdh., sonst Wdh., Zeit oder Strecke. */
export function setValue(s: GhostSet): number {
  if (s.weight_kg != null && s.weight_kg > 0 && s.reps != null) return s.weight_kg * s.reps;
  return s.reps ?? s.duration_seconds ?? s.distance_m ?? 0;
}

export interface GhostScore { ahead: number; even: number; behind: number; myVolume: number; ghostVolume: number }

/**
 * Vergleicht die heute abgehakten Arbeitssätze mit den gleichen Sätzen von damals.
 * Volumen (kg) zählt nur Sätze mit Gewicht, und nur Sätze, die es damals auch gab.
 */
export function ghostScore(
  exercises: { exercise_id: string | null; sets: (GhostSet & { set_type: string; completed: boolean })[] }[],
  ghost: Record<string, { sets: GhostSet[] }>,
): GhostScore {
  const r: GhostScore = { ahead: 0, even: 0, behind: 0, myVolume: 0, ghostVolume: 0 };
  for (const ex of exercises) {
    const g = ex.exercise_id ? ghost[ex.exercise_id] : undefined;
    if (!g) continue;
    const work = ex.sets.filter((s) => s.set_type !== "warmup");
    work.forEach((s, i) => {
      const then = g.sets[i];
      if (!s.completed || !then) return;
      const a = setValue(s);
      const b = setValue(then);
      if (a > b) r.ahead++;
      else if (a < b) r.behind++;
      else r.even++;
      if (s.weight_kg && s.reps) r.myVolume += s.weight_kg * s.reps;
      if (then.weight_kg && then.reps) r.ghostVolume += then.weight_kg * then.reps;
    });
  }
  r.myVolume = Math.round(r.myVolume);
  r.ghostVolume = Math.round(r.ghostVolume);
  return r;
}
