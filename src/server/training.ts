import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EditorWeek } from "@/app/app/training/[programId]/editor-types";

const num = (v: number | string | null) => (v === null ? null : Number(v));

/** Lädt die Struktur einer Programmversion (RLS greift: Kunden nur veröffentlichte, zugewiesene Programme). */
export async function loadVersionStructure(versionId: string): Promise<EditorWeek[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workout_weeks")
    .select(
      "id, week_index, label, phase, is_deload, workout_days(id, day_index, name, is_rest, notes, workout_exercises(id, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max, weight_kg, rest_seconds, tempo, rpe, rir, duration_seconds, distance_m, notes, exercises(name_de, measure)))",
    )
    .eq("version_id", versionId)
    .order("week_index");
  return (data ?? []).map((w) => ({
    key: w.id,
    label: w.label ?? "",
    phase: w.phase ?? "",
    is_deload: w.is_deload,
    days: [...(w.workout_days ?? [])]
      .sort((a, b) => a.day_index - b.day_index)
      .map((d) => ({
        key: d.id,
        day_index: d.day_index,
        name: d.name ?? "",
        is_rest: d.is_rest,
        notes: d.notes ?? "",
        exercises: [...(d.workout_exercises ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((e) => ({
            key: e.id,
            exercise_id: e.exercise_id,
            name: e.exercises?.name_de ?? "–",
            measure: e.exercises?.measure ?? "reps_weight",
            group_key: e.group_key ?? "",
            set_type: e.set_type,
            warmup_sets: e.warmup_sets,
            sets: e.sets,
            reps_min: e.reps_min,
            reps_max: e.reps_max,
            weight_kg: num(e.weight_kg),
            rest_seconds: e.rest_seconds,
            tempo: e.tempo ?? "",
            rpe: num(e.rpe),
            rir: e.rir,
            duration_seconds: e.duration_seconds,
            distance_m: e.distance_m,
            notes: e.notes ?? "",
          })),
      })),
  }));
}

export { isoDateInTz, weekdayIndex, programWeekFor } from "@/lib/training-schedule";
