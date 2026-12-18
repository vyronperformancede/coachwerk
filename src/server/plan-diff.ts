import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadVersionStructure } from "@/server/training";
import { diffPlans, type DiffWeek, type PlanDiff } from "@/lib/coach-tools/plan-diff";
import type { EditorWeek } from "@/app/app/training/[programId]/editor-types";

const toDiff = (weeks: EditorWeek[]): DiffWeek[] => weeks.map((w) => ({
  label: w.label,
  days: w.days.map((d) => ({ day_index: d.day_index, name: d.name, is_rest: d.is_rest, exercises: d.exercises.map((e) => ({
    exercise_id: e.exercise_id, name: e.name, sets: e.sets, reps_min: e.reps_min, reps_max: e.reps_max,
    weight_kg: e.weight_kg, duration_seconds: e.duration_seconds, rest_seconds: e.rest_seconds,
  })) })),
}));

export interface PlanChangeInfo {
  programName: string; fromVersion: number; toVersion: number; effectiveFrom: string | null; publishedAt: string | null;
  note: string | null; diff: PlanDiff;
}

/** M11: letzte zwei veröffentlichte Versionen des aktuell zugewiesenen Programms vergleichen (RLS: nur eigene, veröffentlichte). */
export async function loadPlanChange(programId: string, programName: string): Promise<PlanChangeInfo | null> {
  const supabase = await createClient();
  const { data: versions } = await supabase.from("workout_program_versions").select("id, version, effective_from, published_at, change_note")
    .eq("program_id", programId).in("status", ["published", "superseded"]).order("version", { ascending: false }).limit(2);
  if (!versions || versions.length < 2) return null;
  const [now, prev] = versions;
  const [a, b] = await Promise.all([loadVersionStructure(prev.id), loadVersionStructure(now.id)]);
  return { programName, fromVersion: prev.version, toVersion: now.version, effectiveFrom: now.effective_from, publishedAt: now.published_at,
    note: now.change_note, diff: diffPlans(toDiff(a), toDiff(b)) };
}

/** Für den Hinweis auf der Trainingsseite: neueste Version der letzten 14 Tage (ohne Strukturvergleich). */
export async function recentPlanUpdate(programId: string): Promise<string | null> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data } = await supabase.from("workout_program_versions").select("version, published_at")
    .eq("program_id", programId).in("status", ["published", "superseded"]).gt("version", 1).gte("published_at", since)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  return data?.published_at ?? null;
}
