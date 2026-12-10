import "server-only";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "@/server/files";
import type { Annotation, Point } from "@/lib/video";

/**
 * Signierte URL für die Wiedergabe eines privaten Videos (1 Stunde, damit Spulen/Einzelbilder während der Analyse
 * funktionieren). Der Zugriff wird vorher über RLS auf public.files geprüft; die URL enthält nur IDs.
 */
export async function signedMediaUrl(fileId: string | null, seconds = 3600): Promise<string | null> {
  if (!fileId) return null;
  const supabase = await createClient();
  const { data: f } = await supabase.from("files").select("path, status").eq("id", fileId).maybeSingle();
  if (!f || f.status !== "ready") return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(f.path, seconds);
  return data?.signedUrl ?? null;
}

export async function loadAnnotations(analysisId: string): Promise<Annotation[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("video_annotations").select("id, track, t_start, t_end, kind, points, color, body, audio_file_id")
    .eq("analysis_id", analysisId).order("t_start");
  return (data ?? []).map((a) => ({
    ...a, t_start: Number(a.t_start), t_end: a.t_end == null ? null : Number(a.t_end), points: a.points as unknown as Point[],
    track: a.track as Annotation["track"], kind: a.kind as Annotation["kind"],
  }));
}
