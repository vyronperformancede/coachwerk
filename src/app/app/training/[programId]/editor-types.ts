import type { ProgramStructure, SetType } from "@/lib/validation/training";
import type { CircuitConfig } from "@/lib/workout/circuit";

export interface EditorExercise {
  key: string;
  exercise_id: string;
  name: string;
  measure: string;
  group_key: string;
  set_type: SetType;
  warmup_sets: number;
  sets: number;
  reps_min: number | null;
  reps_max: number | null;
  weight_kg: number | null;
  rest_seconds: number | null;
  tempo: string;
  rpe: number | null;
  rir: number | null;
  duration_seconds: number | null;
  distance_m: number | null;
  notes: string;
}

export interface EditorDay {
  key: string;
  day_index: number;
  name: string;
  is_rest: boolean;
  notes: string;
  /** Zirkel (AMRAP/EMOM/klassisch) je Übungsgruppe; Mitglieder = Übungen mit gleichem group_key */
  circuits: CircuitConfig[];
  exercises: EditorExercise[];
}

export interface EditorWeek {
  key: string;
  label: string;
  phase: string;
  is_deload: boolean;
  days: EditorDay[];
}

/** Zirkel, zu dem eine Übung gehört (über den Gruppen-Schlüssel). */
export const circuitOf = (d: Pick<EditorDay, "circuits">, e: Pick<EditorExercise, "group_key">) =>
  e.group_key ? d.circuits.find((c) => c.key === e.group_key) ?? null : null;

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2));

/** Editor-Zustand → validierbares RPC-Payload. */
export function toStructure(weeks: EditorWeek[]): ProgramStructure {
  return weeks.map((w) => ({
    label: w.label || null,
    phase: w.phase || null,
    is_deload: w.is_deload,
    days: [...w.days]
      .sort((a, b) => a.day_index - b.day_index)
      .map((d) => ({
        day_index: d.day_index,
        name: d.name || null,
        is_rest: d.is_rest,
        notes: d.notes || null,
        // Nur Zirkel mit mindestens einer Übung speichern
        circuits: d.is_rest ? [] : d.circuits.filter((c) => d.exercises.some((e) => e.group_key === c.key)),
        exercises: d.is_rest
          ? []
          : d.exercises.map((e) => ({
              exercise_id: e.exercise_id,
              group_key: e.group_key || null,
              set_type: e.set_type,
              warmup_sets: circuitOf(d, e) ? 0 : e.warmup_sets,
              sets: circuitOf(d, e) ? Math.min(20, circuitOf(d, e)!.rounds) : e.sets,
              reps_min: e.reps_min,
              reps_max: e.reps_max,
              weight_kg: e.weight_kg,
              rest_seconds: e.rest_seconds,
              tempo: e.tempo || null,
              rpe: e.rpe,
              rir: e.rir,
              duration_seconds: e.duration_seconds,
              distance_m: e.distance_m,
              notes: e.notes || null,
            })),
      })),
  }));
}

export function cloneDay(d: EditorDay, day_index = d.day_index): EditorDay {
  return { ...d, key: newKey(), day_index, circuits: d.circuits.map((c) => ({ ...c })), exercises: d.exercises.map((e) => ({ ...e, key: newKey() })) };
}

export function cloneWeek(w: EditorWeek): EditorWeek {
  return { ...w, key: newKey(), days: w.days.map((d) => cloneDay(d)) };
}
