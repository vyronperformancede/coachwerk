"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { librarySlug } from "@/lib/training/muscle-images";
import { requireClient } from "@/server/auth";
import { workoutSyncSchema } from "@/lib/validation/training";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { loadExerciseVideos, type ExerciseVideo } from "@/server/exercise-videos";
import { getLocale } from "@/i18n/server";
import { exerciseName, exerciseTexts } from "@/lib/exercise-name";

export type SyncResult = { ok: true; syncedAt: number } | { ok: false; error: string };

/**
 * Idempotenter Sync eines (ggf. offline erfassten) Trainings. Organisation und Kunde werden
 * serverseitig bestimmt – nie aus dem Client übernommen. RLS erzwingt zusätzlich "nur eigene Daten".
 */
export async function syncWorkoutAction(payload: unknown): Promise<SyncResult> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`sync:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = workoutSyncSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { session, sets, deletedSetIds } = parsed.data;
  const supabase = await createClient();
  const base = { organization_id: membership.organizationId, client_id: clientId };

  // Nur eigene, noch zugängliche Plan-Referenzen übernehmen
  let assignmentId = session.assignment_id;
  if (assignmentId) {
    const { data } = await supabase.from("program_assignments").select("id").eq("id", assignmentId).eq("client_id", clientId).maybeSingle();
    if (!data) assignmentId = null;
  }

  const { error: sErr } = await supabase.from("workout_sessions").upsert({ ...session, ...base, assignment_id: assignmentId }, { onConflict: "id" });
  if (sErr) return { ok: false, error: sErr.code === "42501" ? "errors.forbidden" : "errors.generic" };

  if (deletedSetIds.length) {
    await supabase.from("workout_sets").delete().in("id", deletedSetIds).eq("session_id", session.id);
  }
  if (sets.length) {
    const { error } = await supabase
      .from("workout_sets")
      .upsert(sets.map((s) => ({ ...s, ...base, session_id: session.id })), { onConflict: "id" });
    if (error) return { ok: false, error: "errors.generic" };
  }
  if (session.status === "completed" || session.status === "abandoned") revalidatePath("/kunde/training");
  return { ok: true, syncedAt: Date.now() };
}

export interface ClientExerciseHit { id: string; name: string; measure: string; primary_muscle: string; equipment: string; custom: boolean; slug: string | null }

/** Übungssuche für freies Training / Übung ersetzen (Bibliothek + Übungen der eigenen Organisation). */
export async function searchExercisesForClientAction(query: string, muscle: string | null): Promise<ClientExerciseHit[]> {
  const { membership } = await requireClient();
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  let req = supabase
    .from("exercises")
    .select("id, name_de, name_en, name_tr, slug, primary_muscle, equipment, measure, organization_id")
    .is("archived_at", null)
    .or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`);
  const q = query.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
  if (q) req = req.or(`name_de.ilike.%${q}%,name_en.ilike.%${q}%,name_tr.ilike.%${q}%`);
  if (muscle && /^[a-z_]{2,20}$/.test(muscle)) req = req.eq("primary_muscle", muscle as "chest");
  const { data } = await req.order(locale === "de" ? "name_de" : locale === "tr" ? "name_tr" : "name_en").limit(40);
  return (data ?? []).map((e) => ({ id: e.id, name: exerciseName(e, locale), measure: e.measure, primary_muscle: e.primary_muscle, equipment: e.equipment, custom: e.organization_id !== null, slug: librarySlug(e) }));
}

export interface SwapSuggestions { coach: ClientExerciseHit[]; similar: ClientExerciseHit[]; videos: Record<string, ExerciseVideo> }

/**
 * Vorschläge für „Übung tauschen“: zuerst die vom Coach hinterlegten Alternativen (in beide Richtungen),
 * dann ähnliche Übungen (gleicher Hauptmuskel und gleiche Erfassungsart, bevorzugt gleiches Equipment).
 */
export async function exerciseSwapSuggestionsAction(exerciseId: string): Promise<SwapSuggestions> {
  const { membership } = await requireClient();
  const empty: SwapSuggestions = { coach: [], similar: [], videos: {} };
  if (!z.string().uuid().safeParse(exerciseId).success) return empty;
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  const orgFilter = `organization_id.is.null,organization_id.eq.${membership.organizationId}`;
  const { data: base } = await supabase.from("exercises").select("id, primary_muscle, equipment, measure").eq("id", exerciseId).maybeSingle();
  if (!base) return empty;
  const { data: pairs } = await supabase.from("exercise_alternatives").select("exercise_id, alternative_id")
    .or(`exercise_id.eq.${exerciseId},alternative_id.eq.${exerciseId}`).or(orgFilter).limit(40);
  const coachIds = [...new Set((pairs ?? []).map((p) => (p.exercise_id === exerciseId ? p.alternative_id : p.exercise_id)))].filter((id) => id !== exerciseId);
  const cols = "id, name_de, name_en, name_tr, slug, primary_muscle, equipment, measure, organization_id";
  const [{ data: coachRows }, { data: similarRows }] = await Promise.all([
    coachIds.length ? supabase.from("exercises").select(cols).in("id", coachIds).is("archived_at", null).or(orgFilter) : Promise.resolve({ data: [] as never[] }),
    supabase.from("exercises").select(cols).eq("primary_muscle", base.primary_muscle).eq("measure", base.measure).is("archived_at", null)
      .or(orgFilter).neq("id", exerciseId).order("name_de").limit(40),
  ]);
  const hit = (e: NonNullable<typeof coachRows>[number]): ClientExerciseHit => ({
    id: e.id, name: exerciseName(e, locale), measure: e.measure, primary_muscle: e.primary_muscle, equipment: e.equipment, custom: e.organization_id !== null, slug: librarySlug(e),
  });
  const coach = (coachRows ?? []).map(hit).sort((a, b) => a.name.localeCompare(b.name));
  const taken = new Set(coach.map((c) => c.id));
  const similar = (similarRows ?? []).filter((e) => !taken.has(e.id))
    .sort((a, b) => Number(a.equipment !== base.equipment) - Number(b.equipment !== base.equipment))
    .slice(0, 8).map(hit);
  const videos = await loadExerciseVideos(supabase, [...coach, ...similar].map((e) => e.id));
  return { coach, similar, videos };
}

export type ExerciseInfo = { description: string | null; instructions: string[]; mistakes: string[]; rehab: boolean };

/** Beschreibung, Ausführung und häufige Fehler einer Übung in der Sprache der Oberfläche (Info-Knopf im Training). */
export async function exerciseInfoAction(exerciseId: string): Promise<ExerciseInfo | null> {
  const { membership } = await requireClient();
  if (!z.string().uuid().safeParse(exerciseId).success) return null;
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  const { data: ex } = await supabase.from("exercises")
    .select("primary_muscle, description, description_en, description_tr, instructions, instructions_en, instructions_tr, common_mistakes, common_mistakes_en, common_mistakes_tr")
    .eq("id", exerciseId).or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`).maybeSingle();
  if (!ex) return null;
  const texts = exerciseTexts(ex, locale);
  return { ...texts, rehab: ex.primary_muscle === "rehab_general" || ex.primary_muscle === "mobility" };
}
