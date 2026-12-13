import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_BYTES, sniffFile } from "@/lib/files/sniff";
import { planLimitError } from "@/lib/plan-limits";
import { EXERCISE_VIDEO_BUCKET, removeExerciseVideo } from "@/server/exercise-videos";

/**
 * Eigene Übungsvideos der Coaches direkt in den privaten Speicher hochladen:
 *   1. start: Recht exercises.manage prüfen, exercise_media-Zeile (pending) anlegen, signierte Upload-URL ausgeben
 *   2. Browser lädt die Datei direkt hoch (Fortschrittsanzeige, kein Umweg über die Serverfunktion)
 *   3. complete: Größe und Dateityp (Magic Bytes) prüfen, dann 'ready' und ältere Videos der Übung entfernen
 */
const MIME_EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const startSchema = z.object({
  action: z.literal("start"),
  exerciseId: z.string().uuid(),
  size: z.number().int().positive(),
  mime: z.string().transform((m) => m.split(";")[0].trim().toLowerCase()),
});
const completeSchema = z.object({ action: z.literal("complete"), id: z.string().uuid() });

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return json({ error: "errors.forbidden" }, 403);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "errors.forbidden" }, 401);
  if (!rateLimit(`exercise-video:${auth.user.id}`, 30, 60_000)) return json({ error: "errors.rateLimited" }, 429);
  const staff = await getActiveMembership("staff");
  if (!staff || !(await getPermissions(staff.organizationId)).has("exercises.manage")) return json({ error: "errors.forbidden" }, 403);
  const body = await request.json().catch(() => null);

  const complete = completeSchema.safeParse(body);
  if (complete.success) return finish(supabase, staff.organizationId, complete.data.id);

  const parsed = startSchema.safeParse(body);
  if (!parsed.success) return json({ error: "errors.validation" }, 400);
  const ext = MIME_EXT[parsed.data.mime];
  if (!ext) return json({ error: "files.errorType" }, 400);
  if (parsed.data.size > MAX_BYTES.video) return json({ error: "files.errorTooLarge" }, 400);

  // Übung aus der Bibliothek oder aus der eigenen Organisation (RLS + Prüfung)
  const { data: ex } = await supabase.from("exercises").select("id, organization_id").eq("id", parsed.data.exerciseId).maybeSingle();
  if (!ex || (ex.organization_id !== null && ex.organization_id !== staff.organizationId)) return json({ error: "errors.forbidden" }, 403);

  const id = randomUUID();
  const path = `${staff.organizationId}/${ex.id}/${id}.${ext}`;
  const meta = await supabase.from("exercise_media").insert({
    id, exercise_id: ex.id, organization_id: staff.organizationId, kind: "video", storage_path: path,
    mime_type: parsed.data.mime, size_bytes: parsed.data.size, status: "pending",
  });
  if (meta.error) {
    const limit = planLimitError(meta.error.message);
    return json({ error: limit ?? (meta.error.message.includes("rate_limited") ? "errors.rateLimited" : "errors.forbidden") }, 400);
  }
  const signed = await supabase.storage.from(EXERCISE_VIDEO_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    await supabase.from("exercise_media").delete().eq("id", id);
    return json({ error: "files.errorUpload" }, 400);
  }
  return json({ id, url: signed.data.signedUrl, mime: parsed.data.mime });
}

async function finish(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string, id: string) {
  const { data: m } = await supabase.from("exercise_media").select("id, exercise_id, storage_path, mime_type, size_bytes, status, organization_id")
    .eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (!m?.storage_path) return json({ error: "errors.forbidden" }, 403);
  if (m.status === "ready") return json({ id });
  const fail = async (error: string) => { await removeExerciseVideo(supabase, id); return json({ error }, 400); };

  const bucket = supabase.storage.from(EXERCISE_VIDEO_BUCKET);
  const info = await bucket.info(m.storage_path);
  if (info.error || !info.data || Number(info.data.size) !== m.size_bytes) return fail("files.errorUpload");
  const signed = await bucket.createSignedUrl(m.storage_path, 60);
  if (signed.error || !signed.data) return fail("files.errorUpload");
  const head = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-63" } }).catch(() => null);
  if (!head || !head.ok) return fail("files.errorUpload");
  const sniffed = sniffFile(new Uint8Array(await head.arrayBuffer()).subarray(0, 64));
  const family = (x: string) => (x === "video/quicktime" ? "video/mp4" : x);
  if (!sniffed || sniffed.kind !== "video" || family(sniffed.mime) !== family(m.mime_type ?? "")) return fail("files.errorType");
  const { error } = await supabase.from("exercise_media").update({ status: "ready" }).eq("id", id);
  if (error) return fail("files.errorUpload");

  // Nur ein eigenes Video je Übung: ältere Uploads der Organisation entfernen
  const { data: older } = await supabase.from("exercise_media").select("id").eq("exercise_id", m.exercise_id).eq("organization_id", orgId)
    .eq("kind", "video").neq("id", id);
  for (const o of older ?? []) await removeExerciseVideo(supabase, o.id);
  return json({ id });
}
