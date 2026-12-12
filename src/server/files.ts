import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { asAudio, MAX_BYTES, sniffFile, type FileKind, type Sniffed } from "@/lib/files/sniff";
import { planLimitError } from "@/lib/plan-limits";

export type FilePurpose = Database["public"]["Enums"]["file_purpose"];
export const BUCKET = "client-files";
const MAX_IMAGE_EDGE = 2560;

export interface StoreInput {
  supabase: SupabaseClient<Database>;
  userId: string;
  organizationId: string;
  /** Kundenbezogene Datei … */
  clientId?: string | null;
  /** … oder Chat-Anhang (dann purpose = "message") */
  conversationId?: string | null;
  /** … oder Datei der Dokumentenbibliothek (dann purpose = "document") */
  libraryItemId?: string | null;
  purpose: FilePurpose;
  file: File;
  /** erlaubte Dateiarten; bei "audio" werden WebM/MP4-Container als Audio behandelt */
  allow: FileKind[];
  /** Profilbild: quadratisch zuschneiden (Kantenlänge in px) statt nur zu verkleinern */
  square?: number;
}
export type StoreResult = { ok: true; id: string; mime: string } | { ok: false; error: string };

/**
 * Speichert eine kundenbezogene Datei privat:
 * - Typprüfung über Magic Bytes, Größenlimit je Typ
 * - Bilder werden neu kodiert (JPEG): EXIF/GPS-Metadaten entfernt, Ausrichtung übernommen, max. 2560 px
 * - Metadaten-Zeile zuerst (RLS prüft Zugriff auf den Kunden), dann Upload (Storage-Policy prüft Metadaten)
 * Eine Virenprüfung (z. B. ClamAV) ist als Erweiterungspunkt vorgesehen, siehe SECURITY.md.
 */
export async function storeClientFile(input: StoreInput): Promise<StoreResult> {
  const { supabase, file } = input;
  if ([input.clientId, input.conversationId, input.libraryItemId].filter(Boolean).length !== 1) return { ok: false, error: "errors.validation" };
  if (input.libraryItemId && input.purpose !== "document") return { ok: false, error: "errors.validation" };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "files.errorEmpty" };
  if (file.size > Math.max(...input.allow.map((k) => MAX_BYTES[k]))) return { ok: false, error: "files.errorTooLarge" };
  let bytes = new Uint8Array(await file.arrayBuffer());
  let sniffed: Sniffed | null = sniffFile(bytes);
  if (sniffed && input.allow.includes("audio") && !input.allow.includes("video")) sniffed = asAudio(sniffed);
  if (!sniffed || !input.allow.includes(sniffed.kind)) return { ok: false, error: "files.errorType" };
  if (bytes.length > MAX_BYTES[sniffed.kind]) return { ok: false, error: "files.errorTooLarge" };

  let width: number | null = null;
  let height: number | null = null;
  if (sniffed.kind === "image") {
    try {
      const { data, info } = await sharp(bytes, { failOn: "error", limitInputPixels: 80_000_000 })
        .rotate()
        .resize(input.square
          ? { width: input.square, height: input.square, fit: "cover", position: "attention" }
          : { width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      bytes = new Uint8Array(data);
      width = info.width;
      height = info.height;
      sniffed = { mime: "image/jpeg", ext: "jpg", kind: "image" };
    } catch {
      return { ok: false, error: "files.errorType" };
    }
  }

  const id = randomUUID();
  const path = input.conversationId
    ? `${input.organizationId}/conversations/${input.conversationId}/${id}.${sniffed.ext}`
    : input.libraryItemId
      ? `${input.organizationId}/library/${input.libraryItemId}/${id}.${sniffed.ext}`
      : `${input.organizationId}/${input.clientId}/${input.purpose}/${id}.${sniffed.ext}`;
  const meta = await supabase.from("files").insert({
    id, organization_id: input.organizationId, client_id: input.clientId ?? null, conversation_id: input.conversationId ?? null, library_item_id: input.libraryItemId ?? null, uploaded_by: input.userId,
    purpose: input.purpose, path, mime_type: sniffed.mime, size_bytes: bytes.length, width, height,
  });
  if (meta.error) return { ok: false, error: planLimitError(meta.error.message) ?? "errors.forbidden" };
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: sniffed.mime, upsert: false });
  if (up.error) {
    await supabase.from("files").delete().eq("id", id);
    return { ok: false, error: "files.errorUpload" };
  }
  await supabase.from("files").update({ status: "ready" }).eq("id", id);
  return { ok: true, id, mime: sniffed.mime };
}

/** Entfernt eine selbst hochgeladene Datei (Objekt + Metadaten). */
export async function deleteOwnFile(supabase: SupabaseClient<Database>, id: string) {
  const { data } = await supabase.from("files").select("path").eq("id", id).maybeSingle();
  if (!data) return false;
  const rm = await supabase.storage.from(BUCKET).remove([data.path]);
  if (rm.error) return false;
  const del = await supabase.from("files").delete().eq("id", id).select("id");
  return Boolean(del.data?.length);
}
