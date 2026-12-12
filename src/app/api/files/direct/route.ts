import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions } from "@/server/auth";
import { BUCKET, deleteOwnFile } from "@/server/files";
import { rateLimit } from "@/lib/rate-limit";
import { asAudio, MAX_BYTES, sniffFile, type FileKind } from "@/lib/files/sniff";
import { planLimitError } from "@/lib/plan-limits";
import { loadOrgFeatures } from "@/server/billing";

/**
 * Direkter Upload großer Mediendateien (Videoanalyse, Bildschirmaufnahmen) in den privaten Speicher:
 *   1. start: Rechte prüfen, files-Zeile (pending) anlegen, signierte Upload-URL für genau diesen Pfad ausgeben
 *   2. Browser lädt die Datei direkt hoch (Fortschrittsanzeige, kein Umweg über die Serverfunktion)
 *   3. complete: Größe und Dateityp (Magic Bytes) serverseitig prüfen, erst dann 'ready'; sonst löschen
 */
const SCOPES = {
  analysis_video: { purpose: "video_analysis", kinds: ["video"], staffPermission: "training.manage", clientAllowed: true, clientFeature: null },
  analysis_audio: { purpose: "video_analysis", kinds: ["audio"], staffPermission: "training.manage", clientAllowed: false, clientFeature: null },
  screen_recording: { purpose: "screen_recording", kinds: ["video"], staffPermission: "checkins.manage", clientAllowed: false, clientFeature: null },
  // Laborbefund zum Auslesen per KI: nur der Kunde selbst (große PDF-Dateien über 4,5 MB)
  lab_report: { purpose: "lab_report", kinds: ["pdf", "image"], staffPermission: null, clientAllowed: true, clientFeature: "lab_ai" },
} as const satisfies Record<string, { purpose: string; kinds: readonly FileKind[]; staffPermission: string | null; clientAllowed: boolean; clientFeature: string | null }>;
type Scope = keyof typeof SCOPES;

const MIME_EXT: Record<string, { ext: string; kind: FileKind }> = {
  "video/mp4": { ext: "mp4", kind: "video" }, "video/webm": { ext: "webm", kind: "video" }, "video/quicktime": { ext: "mov", kind: "video" },
  "audio/webm": { ext: "webm", kind: "audio" }, "audio/mp4": { ext: "m4a", kind: "audio" }, "audio/ogg": { ext: "ogg", kind: "audio" }, "audio/mpeg": { ext: "mp3", kind: "audio" },
  "application/pdf": { ext: "pdf", kind: "pdf" }, "image/jpeg": { ext: "jpg", kind: "image" }, "image/png": { ext: "png", kind: "image" }, "image/webp": { ext: "webp", kind: "image" },
};

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const startSchema = z.object({
  action: z.literal("start"),
  scope: z.enum(Object.keys(SCOPES) as [Scope, ...Scope[]]),
  clientId: z.string().uuid().optional(),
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
  if (!rateLimit(`direct-upload:${auth.user.id}`, 30, 60_000)) return json({ error: "errors.rateLimited" }, 429);
  const body = await request.json().catch(() => null);

  const complete = completeSchema.safeParse(body);
  if (complete.success) return finish(supabase, auth.user.id, complete.data.id);

  const parsed = startSchema.safeParse(body);
  if (!parsed.success) return json({ error: "errors.validation" }, 400);
  const scope = SCOPES[parsed.data.scope];
  const type = MIME_EXT[parsed.data.mime];
  if (!type || !(scope.kinds as readonly FileKind[]).includes(type.kind)) return json({ error: "files.errorType" }, 400);
  if (parsed.data.size > MAX_BYTES[type.kind]) return json({ error: "files.errorTooLarge" }, 400);

  // Team (mit Recht und Zugriff auf den Kunden) oder – wo erlaubt – der Kunde selbst
  let organizationId: string | null = null, clientId: string | null = null;
  const staff = parsed.data.clientId ? await getActiveMembership("staff") : null;
  if (staff && scope.staffPermission && (await getPermissions(staff.organizationId)).has(scope.staffPermission)) {
    const { data: c } = await supabase.from("clients").select("id").eq("id", parsed.data.clientId!).eq("organization_id", staff.organizationId).maybeSingle();
    if (c) { organizationId = staff.organizationId; clientId = c.id; }
  } else if (scope.clientAllowed && !parsed.data.clientId) {
    const m = await getActiveMembership("client");
    if (m) {
      const { data: me } = await supabase.from("clients").select("id").eq("organization_id", m.organizationId).eq("user_id", auth.user.id).maybeSingle();
      const featureOk = !scope.clientFeature || (await loadOrgFeatures(m.organizationId)).has(scope.clientFeature);
      if (me && featureOk) { organizationId = m.organizationId; clientId = me.id; }
    }
  }
  if (!organizationId || !clientId) return json({ error: "errors.forbidden" }, 403);

  const id = randomUUID();
  const path = `${organizationId}/${clientId}/${scope.purpose}/${id}.${type.ext}`;
  const meta = await supabase.from("files").insert({
    id, organization_id: organizationId, client_id: clientId, uploaded_by: auth.user.id,
    purpose: scope.purpose, path, mime_type: parsed.data.mime, size_bytes: parsed.data.size,
  });
  if (meta.error) return json({ error: planLimitError(meta.error.message) ?? "errors.forbidden" }, 400);
  const signed = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    await supabase.from("files").delete().eq("id", id);
    return json({ error: "files.errorUpload" }, 400);
  }
  return json({ id, url: signed.data.signedUrl, mime: parsed.data.mime });
}

async function finish(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string) {
  const { data: file } = await supabase.from("files").select("id, path, mime_type, size_bytes, status, uploaded_by").eq("id", id).maybeSingle();
  if (!file || file.uploaded_by !== userId) return json({ error: "errors.forbidden" }, 403);
  if (file.status === "ready") return json({ id, mime: file.mime_type });
  const fail = async (error: string) => { await deleteOwnFile(supabase, id); return json({ error }, 400); };

  const info = await supabase.storage.from(BUCKET).info(file.path);
  if (info.error || !info.data || Number(info.data.size) !== file.size_bytes) return fail("files.errorUpload");
  const signed = await supabase.storage.from(BUCKET).createSignedUrl(file.path, 60);
  if (signed.error || !signed.data) return fail("files.errorUpload");
  const head = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-63" } }).catch(() => null);
  if (!head || !head.ok) return fail("files.errorUpload");
  const bytes = new Uint8Array(await head.arrayBuffer()).subarray(0, 64);
  let sniffed = sniffFile(bytes);
  if (sniffed && file.mime_type.startsWith("audio/")) sniffed = asAudio(sniffed);
  // Deklarierter und tatsächlicher Typ müssen übereinstimmen (MP4/MOV-Varianten gleichwertig)
  const family = (m: string) => (m === "video/quicktime" ? "video/mp4" : m);
  if (!sniffed || family(sniffed.mime) !== family(file.mime_type)) return fail("files.errorType");
  const { error } = await supabase.from("files").update({ status: "ready" }).eq("id", id);
  if (error) return fail("files.errorUpload");
  return json({ id, mime: file.mime_type });
}
