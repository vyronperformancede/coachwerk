import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "@/server/files";

/** Gültigkeit der signierten Bild-URLs (Seiten werden dynamisch gerendert) */
const TTL_SECONDS = 60 * 60;

/**
 * Signierte URLs für Profilbilder (Datei-IDs aus clients.avatar_file_id).
 * Zugriff prüft RLS (files_select + Storage-Policy): Team mit Zugriff auf die Akte und der Kunde selbst.
 */
export async function signAvatars(fileIds: (string | null | undefined)[], client?: SupabaseClient<Database>): Promise<Map<string, string>> {
  const ids = [...new Set(fileIds.filter((id): id is string => Boolean(id)))];
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  const supabase = client ?? (await createClient());
  const { data: files } = await supabase.from("files").select("id, path").in("id", ids).eq("purpose", "avatar").eq("status", "ready");
  if (!files?.length) return out;
  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(files.map((f) => f.path), TTL_SECONDS);
  const byPath = new Map(files.map((f) => [f.path, f.id]));
  for (const s of signed ?? []) {
    const id = s.path ? byPath.get(s.path) : undefined;
    if (id && s.signedUrl && !s.error) out.set(id, s.signedUrl);
  }
  return out;
}

/** Eine einzelne signierte URL (oder null). */
export async function signAvatar(fileId: string | null | undefined): Promise<string | null> {
  if (!fileId) return null;
  return (await signAvatars([fileId])).get(fileId) ?? null;
}
