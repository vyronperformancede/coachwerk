import type { TrackerExercise, TrackerSet, TrackerState } from "./tracker-model";
import { toSyncPayload } from "./tracker-model";
import type { LiveSync } from "@/lib/validation/live";

/** Zustand einer Live-Einheit (lokal gespeichert, offline-fähig). */
export interface LiveAthlete { client_id: string; name: string; tracker: TrackerState }
export interface LiveState {
  id: string;
  title: string;
  status: "in_progress" | "completed" | "abandoned";
  started_at: string;
  finished_at: string | null;
  notes: string;
  group_id: string | null;
  athletes: LiveAthlete[];
  updatedAt: number;
  syncedAt: number | null;
}

export interface PlanDayOption {
  key: string;
  label: string;
  exercises: { planned_id: string; exercise_id: string | null; name: string; measure: string; group_key: string; rest_seconds: number | null; target: string; notes: string; set_type: TrackerSet["set_type"]; sets: number; warmup_sets: number; reps: number | null; weight_kg: number | null; duration_seconds: number | null; distance_m: number | null }[];
}

export const newSet = (prev?: Partial<TrackerSet>, set_type: TrackerSet["set_type"] = "work"): TrackerSet => ({
  id: crypto.randomUUID(), set_type, weight_kg: prev?.weight_kg ?? null, reps: prev?.reps ?? null, rpe: null, rir: null,
  duration_seconds: prev?.duration_seconds ?? null, distance_m: prev?.distance_m ?? null, completed: false, completed_at: null,
});

/** Plan-Tag in Tracker-Übungen umwandeln (Vorgaben als Startwerte, Aufwärmsätze ohne Gewicht). */
export function exercisesFromDay(day: PlanDayOption): TrackerExercise[] {
  return day.exercises.map((p) => ({
    key: crypto.randomUUID(), exercise_id: p.exercise_id, name: p.name, measure: p.measure, planned_exercise_id: p.planned_id,
    group_key: p.group_key, rest_seconds: p.rest_seconds, target: p.target, notes: p.notes, skipped: false,
    sets: [
      ...Array.from({ length: p.warmup_sets }, () => newSet({ duration_seconds: p.duration_seconds, distance_m: p.distance_m }, "warmup")),
      ...Array.from({ length: Math.max(1, p.sets) }, () => newSet({ weight_kg: p.weight_kg, reps: p.reps, duration_seconds: p.duration_seconds, distance_m: p.distance_m }, p.set_type)),
    ],
  }));
}

/** Abschluss: Athleten mit mindestens einem erledigten Satz → abgeschlossen, sonst abgebrochen. */
export function finishLive(state: LiveState, status: "completed" | "abandoned", nowIso = new Date().toISOString()): LiveState {
  return {
    ...state, status, finished_at: nowIso, updatedAt: Date.now(),
    athletes: state.athletes.map((a) => {
      const done = a.tracker.exercises.some((e) => e.sets.some((s) => s.completed));
      return { ...a, tracker: { ...a.tracker, status: status === "completed" && done ? "completed" : "abandoned", finished_at: nowIso } };
    }),
  };
}

export function toLiveSync(state: LiveState): LiveSync {
  return {
    live: { id: state.id, title: state.title.slice(0, 120), status: state.status, started_at: state.started_at, finished_at: state.finished_at, notes: state.notes ? state.notes.slice(0, 4000) : null, group_id: state.group_id },
    athletes: state.athletes.map((a) => ({ client_id: a.client_id, sync: toSyncPayload({ ...a.tracker, title: state.title }) })),
  };
}
