import "server-only";
import { createClient } from "@/lib/supabase/server";
import { programWeekFor as weekFor, weekdayIndex as dayIdx } from "@/lib/training-schedule";
import type { EditorWeek } from "@/app/app/training/[programId]/editor-types";
import { getLocale } from "@/i18n/server";
import { exerciseName } from "@/lib/exercise-name";
import { parseCircuits } from "@/lib/workout/circuit";

const num = (v: number | string | null) => (v === null ? null : Number(v));

/** Lädt die Struktur einer Programmversion (RLS greift: Kunden nur veröffentlichte, zugewiesene Programme). */
export async function loadVersionStructure(versionId: string): Promise<EditorWeek[]> {
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  const { data } = await supabase
    .from("workout_weeks")
    .select(
      "id, week_index, label, phase, is_deload, workout_days(id, day_index, name, is_rest, notes, circuits, workout_exercises(id, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max, weight_kg, rest_seconds, tempo, rpe, rir, duration_seconds, distance_m, notes, exercises(name_de, name_en, name_tr, measure)))",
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
        circuits: parseCircuits(d.circuits),
        exercises: [...(d.workout_exercises ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((e) => ({
            key: e.id,
            exercise_id: e.exercise_id,
            name: exerciseName(e.exercises, locale),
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

/**
 * Aktuelle Planwoche und heutiger Trainingstag eines Kunden (zugewiesenes Programm, gültige Version am Datum).
 * Wird von der Trainingsseite und der Kunden-Startseite verwendet.
 */
export async function loadTodayPlan(clientId: string, today: string) {
  const supabase = await createClient();
  const { data: assignments } = await supabase.from("program_assignments").select("id, program_id, start_date, end_date, repeat, status, workout_programs(name)")
    .eq("client_id", clientId).in("status", ["active", "scheduled"]).lte("start_date", today).order("start_date", { ascending: false });
  const assignment = (assignments ?? []).find((a) => !a.end_date || a.end_date >= today) ?? null;
  let plan: { weekIndex: number; weekLabel: string | null; days: EditorWeek["days"] } | null = null;
  if (assignment) {
    const { data: versionId } = await supabase.rpc("program_version_on", { p_program: assignment.program_id, p_date: today });
    if (versionId) {
      const weeks = await loadVersionStructure(versionId);
      const wi = weekFor(assignment.start_date, today, weeks.length, assignment.repeat);
      if (wi !== null) plan = { weekIndex: wi, weekLabel: weeks[wi].label || null, days: weeks[wi].days };
    }
  }
  const todayIdx = dayIdx(today);
  const todayDay = plan?.days.find((d) => d.day_index === todayIdx) ?? null;
  return { assignment, plan, todayIdx, todayDay };
}
