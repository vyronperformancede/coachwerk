import type { SetType, WorkoutSync } from "@/lib/validation/training";
import type { CircuitConfig, CircuitResult, CircuitRun } from "./circuit";

export interface TrackerSet {
  id: string;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  duration_seconds: number | null;
  distance_m: number | null;
  completed: boolean;
  completed_at: string | null;
}

export interface TrackerExercise {
  key: string;
  exercise_id: string | null;
  name: string;
  measure: string;
  /** Slug der Bibliotheksübung (für das Muskelbild); fehlt bei eigenen Übungen und älteren Offline-Ständen. */
  slug?: string | null;
  /** Ursprünglich geplante Übung, wenn im Training getauscht wurde (nur lokal angezeigt) */
  original_name?: string | null;
  planned_exercise_id: string | null;
  group_key: string;
  /** Zirkel: Arbeitszeit je Durchgang in Sekunden (null = nach Wiederholungen, wartet auf „Erledigt“) */
  work_seconds?: number | null;
  rest_seconds: number | null;
  target: string;
  notes: string;
  skipped: boolean;
  sets: TrackerSet[];
}

/** Zirkel im Training: Einstellungen + lokaler Ablauf (nur auf dem Gerät) + Ergebnis (wird synchronisiert). */
export type TrackerCircuit = CircuitConfig & { run: CircuitRun | null; result: CircuitResult | null };

export type SessionStatus = "in_progress" | "paused" | "completed" | "abandoned";

export interface TrackerState {
  id: string;
  assignment_id: string | null;
  workout_day_id: string | null;
  title: string;
  status: SessionStatus;
  started_at: string;
  /** Freies Training: Zeit läuft erst ab „Start“ oder dem ersten abgehakten Satz; bis dahin nur lokal, ohne Sync. */
  not_started?: boolean;
  finished_at: string | null;
  paused_seconds: number;
  paused_at: string | null;
  perceived_exertion: number | null;
  notes: string;
  exercises: TrackerExercise[];
  /** Zirkel (fehlt bei älteren Offline-Ständen) */
  circuits?: TrackerCircuit[];
  deletedSetIds: string[];
  /** Lokaler Änderungszeitpunkt (ms) und letzter erfolgreicher Sync. */
  updatedAt: number;
  syncedAt: number | null;
}

/** Bester bisheriger Wert je Übung (für Rekord-Erkennung offline). */
export type KnownRecords = Record<string, { e1rm?: number; max_weight?: number; max_reps?: number }>;

/** Geschätztes 1RM nach Epley; nur für 1–12 Wiederholungen (identisch zur DB-Funktion). */
export function estimate1rm(weight: number | null, reps: number | null): number | null {
  if (weight == null || reps == null || reps < 1 || reps > 12) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export type PrKind = "e1rm" | "max_weight" | "max_reps";

/** Welche Rekorde bricht ein abgeschlossener Satz? Aufwärmsätze zählen nicht. */
export function recordsBroken(set: TrackerSet, known: KnownRecords[string] | undefined): PrKind[] {
  if (!set.completed || set.set_type === "warmup") return [];
  const out: PrKind[] = [];
  const e = estimate1rm(set.weight_kg, set.reps);
  if (e != null && e > (known?.e1rm ?? 0)) out.push("e1rm");
  if (set.weight_kg != null && set.weight_kg > 0 && (set.reps ?? 0) > 0 && set.weight_kg > (known?.max_weight ?? 0)) out.push("max_weight");
  if ((set.reps ?? 0) > 0 && (set.reps ?? 0) > (known?.max_reps ?? 0)) out.push("max_reps");
  return out;
}

/** Bekannte Rekorde nach einem Satz fortschreiben (damit nicht jeder weitere Satz erneut als Rekord gilt). */
export function applyRecords(known: KnownRecords, exerciseId: string, set: TrackerSet): KnownRecords {
  if (!set.completed || set.set_type === "warmup") return known;
  const cur = known[exerciseId] ?? {};
  const e = estimate1rm(set.weight_kg, set.reps);
  return {
    ...known,
    [exerciseId]: {
      e1rm: Math.max(cur.e1rm ?? 0, e ?? 0),
      max_weight: (set.reps ?? 0) > 0 ? Math.max(cur.max_weight ?? 0, set.weight_kg ?? 0) : cur.max_weight,
      max_reps: Math.max(cur.max_reps ?? 0, set.reps ?? 0),
    },
  };
}

export function sessionStats(state: Pick<TrackerState, "exercises">) {
  let sets = 0, reps = 0, volume = 0;
  for (const ex of state.exercises) {
    for (const s of ex.sets) {
      if (!s.completed || s.set_type === "warmup") continue;
      sets += 1;
      reps += s.reps ?? 0;
      volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
    }
  }
  return { sets, reps, volume: Math.round(volume) };
}

/** Zeit starten (freies Training): Startzeitpunkt auf jetzt, keine Pausen. */
export function startClock<T extends Pick<TrackerState, "started_at" | "not_started" | "paused_seconds" | "paused_at" | "status">>(state: T, now = Date.now()): T {
  if (!state.not_started) return state;
  return { ...state, not_started: false, started_at: new Date(now).toISOString(), paused_seconds: 0, paused_at: null, status: "in_progress" };
}

/** Ist im Training schon etwas passiert, das die Zeit starten soll (abgehakter Satz oder laufender Zirkel)? */
export function hasActivity(state: Pick<TrackerState, "exercises" | "circuits">) {
  return state.exercises.some((e) => e.sets.some((x) => x.completed)) || (state.circuits ?? []).some((c) => c.run !== null || c.result !== null);
}

/** Aktive Trainingsdauer in Sekunden (ohne Pausen). */
export function activeSeconds(state: Pick<TrackerState, "started_at" | "finished_at" | "paused_seconds" | "paused_at"> & { not_started?: boolean }, now = Date.now()) {
  if (state.not_started) return 0;
  const end = state.finished_at ? Date.parse(state.finished_at) : state.paused_at ? Date.parse(state.paused_at) : now;
  return Math.max(0, Math.floor((end - Date.parse(state.started_at)) / 1000) - state.paused_seconds);
}

export function formatDuration(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Lokalen Zustand in das validierte Sync-Format überführen. */
export function toSyncPayload(state: TrackerState): WorkoutSync {
  return {
    session: {
      id: state.id,
      assignment_id: state.assignment_id,
      workout_day_id: state.workout_day_id,
      title: state.title.slice(0, 120),
      status: state.status,
      started_at: state.started_at,
      finished_at: state.finished_at,
      paused_seconds: Math.min(86400, Math.max(0, Math.round(state.paused_seconds))),
      perceived_exertion: state.perceived_exertion,
      notes: state.notes ? state.notes.slice(0, 4000) : null,
      circuit_results: (state.circuits ?? []).flatMap((c) => (c.result ? [c.result] : [])).slice(0, 8),
    },
    sets: state.exercises.flatMap((ex, order) =>
      ex.sets.map((s, i) => ({
        id: s.id,
        exercise_id: ex.exercise_id,
        exercise_name: ex.name.slice(0, 120),
        planned_exercise_id: ex.planned_exercise_id,
        exercise_order: order,
        set_index: i,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        rpe: s.rpe,
        rir: s.rir,
        duration_seconds: s.duration_seconds,
        distance_m: s.distance_m,
        completed: s.completed,
        completed_at: s.completed_at,
        notes: null,
      })),
    ),
    deletedSetIds: state.deletedSetIds,
  };
}
