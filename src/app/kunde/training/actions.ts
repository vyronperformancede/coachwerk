"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { librarySlug } from "@/lib/training/muscle-images";
import { requireClient } from "@/server/auth";
import { workoutSyncSchema } from "@/lib/validation/training";
import { rateLimit } from "@/lib/rate-limit";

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
  const supabase = await createClient();
  let req = supabase
    .from("exercises")
    .select("id, name_de, slug, primary_muscle, equipment, measure, organization_id")
    .is("archived_at", null)
    .or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`);
  const q = query.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
  if (q) req = req.or(`name_de.ilike.%${q}%,name_en.ilike.%${q}%`);
  if (muscle && /^[a-z_]{2,20}$/.test(muscle)) req = req.eq("primary_muscle", muscle as "chest");
  const { data } = await req.order("name_de").limit(40);
  return (data ?? []).map((e) => ({ id: e.id, name: e.name_de, measure: e.measure, primary_muscle: e.primary_muscle, equipment: e.equipment, custom: e.organization_id !== null, slug: librarySlug(e) }));
}
