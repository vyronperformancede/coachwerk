import { prescription } from "@/lib/workout/prescription";
import { librarySlug } from "@/lib/training/muscle-images";
import { exerciseName, type ExerciseNames } from "@/lib/exercise-name";
import { lighterWeight } from "@/lib/cycle/phase";
import { adjustedSets } from "@/lib/recovery/score";
import type { CircuitConfig } from "@/lib/workout/circuit";
import type { TrackerExercise } from "@/lib/workout/tracker-model";
import type { MessageKey } from "@/i18n/translate";

type T = (k: MessageKey, v?: Record<string, string | number>) => string;
type SetType = TrackerExercise["sets"][number]["set_type"];
const n = (v: number | string | null) => (v === null ? null : Number(v));

/** Geplante Übung eines Plantags (Zeile aus workout_exercises mit Bibliotheksdaten). */
export interface PlannedRow {
  id: string;
  exercise_id: string | null;
  sort_order: number;
  group_key: string | null;
  set_type: SetType;
  sets: number;
  warmup_sets: number;
  reps_min: number | null;
  reps_max: number | null;
  weight_kg: number | string | null;
  rpe: number | string | null;
  rir: number | null;
  tempo: string | null;
  duration_seconds: number | null;
  distance_m: number | null;
  rest_seconds: number | null;
  notes: string | null;
  exercises: (ExerciseNames & { measure: string; slug: string | null; organization_id: string | null }) | null;
}

/**
 * Übungen und Sätze eines Plantags für den Trainings-Tracker (online beim Start und für das Offline-Paket).
 * weightCut: Gewichte in % reduzieren (leichter starten), dropSets: Arbeitssätze weniger.
 */
export function planDayExercises(rows: PlannedRow[], circuits: CircuitConfig[], opts: { t: T; locale: string; weightCut?: number; dropSets?: number; uuid?: () => string }): TrackerExercise[] {
  const { t, locale, weightCut = 0, dropSets = 0 } = opts;
  const uuid = opts.uuid ?? (() => crypto.randomUUID());
  return [...rows]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((p, i) => {
      const circuit = p.group_key ? circuits.find((c) => c.key === p.group_key) : undefined;
      const presc = { ...p, weight_kg: n(p.weight_kg), rpe: n(p.rpe), tempo: p.tempo ?? "" };
      const mk = (set_type: SetType) => ({
        id: uuid(), set_type, weight_kg: set_type === "warmup" ? null : lighterWeight(presc.weight_kg, weightCut),
        reps: set_type === "warmup" ? null : (p.reps_max ?? p.reps_min), rpe: null, rir: null,
        duration_seconds: p.duration_seconds, distance_m: p.distance_m, completed: false, completed_at: null,
      });
      return {
        key: `${i}-${p.id}`, exercise_id: p.exercise_id, name: exerciseName(p.exercises, locale), measure: p.exercises?.measure ?? "reps_weight",
        slug: p.exercises ? librarySlug(p.exercises) : null,
        planned_exercise_id: p.id, group_key: p.group_key ?? "", rest_seconds: p.rest_seconds, target: prescription(presc, t), notes: p.notes ?? "",
        work_seconds: circuit ? p.duration_seconds : null,
        skipped: false,
        // Zirkel: ein Satz je Runde (AMRAP: Runden kommen beim Training dazu), keine Aufwärmsätze
        sets: circuit
          ? Array.from({ length: circuit.mode === "amrap" ? 1 : circuit.rounds }, () => mk(p.set_type === "warmup" ? "work" : p.set_type))
          : [...Array.from({ length: p.warmup_sets }, () => mk("warmup")), ...Array.from({ length: adjustedSets(p.sets, dropSets) }, () => mk(p.set_type))],
      };
    });
}
