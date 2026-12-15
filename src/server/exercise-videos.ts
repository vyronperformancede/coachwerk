import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export const EXERCISE_VIDEO_BUCKET = "exercise-videos";

/** Eigenes Übungsvideo samt Speicherobjekt entfernen (RLS: Recht exercises.manage). */
export async function removeExerciseVideo(supabase: SupabaseClient<Database>, id: string): Promise<boolean> {
  const { data: m } = await supabase.from("exercise_media").select("id, storage_path").eq("id", id).maybeSingle();
  if (!m?.storage_path) return false;
  await supabase.storage.from(EXERCISE_VIDEO_BUCKET).remove([m.storage_path]);
  const { error } = await supabase.from("exercise_media").delete().eq("id", id);
  return !error;
}

export interface ExerciseVideo { kind: "upload" | "link"; src: string }

/**
 * Video je Übung für die Anzeige: eigenes Video der Organisation vor hinterlegtem Link.
 * Liefert nur, was die angemeldete Person per RLS sehen darf.
 */
export async function loadExerciseVideos(supabase: SupabaseClient<Database>, exerciseIds: string[]): Promise<Record<string, ExerciseVideo>> {
  const out: Record<string, ExerciseVideo> = {};
  if (!exerciseIds.length) return out;
  const { data } = await supabase.from("exercise_media").select("id, exercise_id, kind, url, storage_path, status, created_at")
    .in("exercise_id", exerciseIds).in("kind", ["video", "video_url"]).eq("status", "ready").order("created_at", { ascending: false });
  for (const m of data ?? []) {
    const cur = out[m.exercise_id];
    if (m.kind === "video" && m.storage_path) {
      if (!cur || cur.kind === "link") out[m.exercise_id] = { kind: "upload", src: `/api/exercise-videos/${m.id}` };
    } else if (m.kind === "video_url" && m.url && !cur) {
      out[m.exercise_id] = { kind: "link", src: m.url };
    }
  }
  return out;
}
