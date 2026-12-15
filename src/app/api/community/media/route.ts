import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_BYTES, sniffFile } from "@/lib/files/sniff";
import { COMMUNITY_MEDIA_BUCKET, COMMUNITY_MEDIA_TYPES } from "@/lib/community";

/**
 * Direkt-Upload von Bildern/Videos für Community-Beiträge (große Dateien gehen nicht durch die Serverfunktion):
 *   1. start: Bereich muss lesbar sein (RLS/Trigger), Zeile 'pending' anlegen, signierte Upload-URL für genau diesen Pfad
 *   2. Browser lädt direkt in den privaten Bucket 'community-media'
 *   3. complete: Größe und Typ (Magic Bytes) prüfen, erst dann 'ready'; sonst Datei und Zeile löschen
 *   4. discard: eigenen, noch nicht veröffentlichten Upload entfernen
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const startSchema = z.object({
  action: z.literal("start"),
  spaceId: z.string().uuid(),
  size: z.number().int().positive(),
  mime: z.string().transform((m) => m.split(";")[0].trim().toLowerCase()),
  width: z.number().int().min(1).max(10000).optional(),
  height: z.number().int().min(1).max(10000).optional(),
});
const idSchema = z.object({ action: z.enum(["complete", "discard"]), id: z.string().uuid() });

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return json({ error: "errors.forbidden" }, 403);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "errors.forbidden" }, 401);
  if (!rateLimit(`community-media:${auth.user.id}`, 30, 60_000)) return json({ error: "errors.rateLimited" }, 429);
  const body = await request.json().catch(() => null);

  const byId = idSchema.safeParse(body);
  if (byId.success) return byId.data.action === "complete" ? finish(supabase, auth.user.id, byId.data.id) : discard(supabase, auth.user.id, byId.data.id);

  const parsed = startSchema.safeParse(body);
  if (!parsed.success) return json({ error: "errors.validation" }, 400);
  const type = COMMUNITY_MEDIA_TYPES[parsed.data.mime as keyof typeof COMMUNITY_MEDIA_TYPES];
  if (!type) return json({ error: "community.media.errorType" }, 400);
  if (parsed.data.size > MAX_BYTES[type.kind]) return json({ error: "community.media.errorSize" }, 400);

  const { data: space } = await supabase.from("community_spaces").select("id, organization_id").eq("id", parsed.data.spaceId).maybeSingle();
  if (!space) return json({ error: "errors.forbidden" }, 403);
  const id = randomUUID();
  const path = `${space.organization_id}/${space.id}/${id}.${type.ext}`;
  const meta = await supabase.from("community_media").insert({
    id, organization_id: space.organization_id, space_id: space.id, uploaded_by: auth.user.id, kind: type.kind, path,
    mime_type: parsed.data.mime, size_bytes: parsed.data.size, width: parsed.data.width ?? null, height: parsed.data.height ?? null,
  });
  if (meta.error) {
    if (meta.error.message.includes("staff_only")) return json({ error: "community.errors.staffOnly" }, 403);
    if (meta.error.message.includes("rate_limited")) return json({ error: "errors.rateLimited" }, 429);
    return json({ error: "errors.forbidden" }, 403);
  }
  const signed = await supabase.storage.from(COMMUNITY_MEDIA_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    await supabase.from("community_media").delete().eq("id", id);
    return json({ error: "community.media.failed" }, 400);
  }
  return json({ id, url: signed.data.signedUrl });
}

type Db = Awaited<ReturnType<typeof createClient>>;

async function discard(supabase: Db, userId: string, id: string) {
  const { data: m } = await supabase.from("community_media").select("path, uploaded_by, post_id").eq("id", id).maybeSingle();
  if (!m || m.uploaded_by !== userId || m.post_id) return json({ error: "errors.forbidden" }, 403);
  await supabase.storage.from(COMMUNITY_MEDIA_BUCKET).remove([m.path]);
  await supabase.from("community_media").delete().eq("id", id);
  return json({ ok: true });
}

async function finish(supabase: Db, userId: string, id: string) {
  const { data: m } = await supabase.from("community_media").select("id, path, mime_type, size_bytes, status, uploaded_by").eq("id", id).maybeSingle();
  if (!m || m.uploaded_by !== userId) return json({ error: "errors.forbidden" }, 403);
  if (m.status === "ready") return json({ id });
  const fail = async (error: string) => { await discard(supabase, userId, id); return json({ error }, 400); };

  const info = await supabase.storage.from(COMMUNITY_MEDIA_BUCKET).info(m.path);
  if (info.error || !info.data || Number(info.data.size) !== m.size_bytes) return fail("community.media.failed");
  const signed = await supabase.storage.from(COMMUNITY_MEDIA_BUCKET).createSignedUrl(m.path, 60);
  if (signed.error || !signed.data) return fail("community.media.failed");
  const head = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-63" } }).catch(() => null);
  if (!head || !head.ok) return fail("community.media.failed");
  const sniffed = sniffFile(new Uint8Array(await head.arrayBuffer()).subarray(0, 64));
  // Deklarierter und tatsächlicher Typ müssen übereinstimmen (MP4/MOV-Varianten gleichwertig)
  const family = (x: string) => (x === "video/quicktime" ? "video/mp4" : x);
  if (!sniffed || (sniffed.kind !== "image" && sniffed.kind !== "video") || family(sniffed.mime) !== family(m.mime_type)) return fail("community.media.errorType");
  const { error } = await supabase.from("community_media").update({ status: "ready" }).eq("id", id);
  if (error) return fail("community.media.failed");
  return json({ id });
}
