import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { sniffFile } from "@/lib/files/sniff";
import { SUPPORT_MAX_BYTES } from "@/lib/support";

export const SUPPORT_BUCKET = "support-files";

/**
 * Anhang an eine eigene Support-Nachricht speichern:
 * Typprüfung über Magic Bytes (nur Bilder und PDF), Bilder neu kodiert (EXIF/Standort entfernt, max. 2560 px),
 * Metadaten zuerst (RLS prüft Nachricht und Ticket), dann Upload (Storage-Policy prüft Metadaten), dann „ready“.
 */
export async function storeSupportAttachment(supabase: SupabaseClient<Database>, userId: string, ticketId: string, messageId: string, file: File)
  : Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (file.size === 0) return { ok: false, error: "files.errorEmpty" };
  if (file.size > SUPPORT_MAX_BYTES) return { ok: false, error: "files.errorTooLarge" };
  let bytes = new Uint8Array(await file.arrayBuffer());
  let sniffed = sniffFile(bytes);
  if (!sniffed || (sniffed.kind !== "image" && sniffed.kind !== "pdf")) return { ok: false, error: "files.errorType" };
  if (sniffed.kind === "image") {
    try {
      const out = await sharp(bytes, { failOn: "error", limitInputPixels: 80_000_000 }).rotate()
        .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" })
        .jpeg({ quality: 85, mozjpeg: true }).toBuffer();
      bytes = new Uint8Array(out);
      sniffed = { mime: "image/jpeg", ext: "jpg", kind: "image" };
    } catch {
      return { ok: false, error: "files.errorType" };
    }
  }
  const id = randomUUID();
  const path = `${ticketId}/${id}.${sniffed.ext}`;
  // Dateiname nur zur Anzeige (ohne Steuerzeichen/Pfadtrenner); Endung passend zum geprüften Typ
  const base = file.name.replace(/[\u0000-\u001f\\/]/g, "").replace(/\.[A-Za-z0-9]{1,5}$/, "").trim().slice(0, 180) || "anhang";
  const meta = await supabase.from("support_attachments").insert({
    id, ticket_id: ticketId, message_id: messageId, uploaded_by: userId, file_name: `${base}.${sniffed.ext}`, path, mime_type: sniffed.mime, size_bytes: bytes.length,
  });
  if (meta.error) return { ok: false, error: meta.error.message.includes("too_many") ? "bizTools.support.tooMany" : meta.error.message.includes("rate_limited") ? "errors.rateLimited" : "errors.forbidden" };
  const up = await supabase.storage.from(SUPPORT_BUCKET).upload(path, bytes, { contentType: sniffed.mime, upsert: false });
  if (up.error) {
    await supabase.from("support_attachments").delete().eq("id", id);
    return { ok: false, error: "files.errorUpload" };
  }
  await supabase.from("support_attachments").update({ status: "ready" }).eq("id", id);
  return { ok: true, id };
}

export type SupportAttachment = { id: string; message_id: string | null; file_name: string; mime_type: string; size_bytes: number };

/** Fertige Anhänge eines Tickets (RLS: nur wer das Ticket sieht). */
export async function loadSupportAttachments(supabase: SupabaseClient<Database>, ticketId: string): Promise<SupportAttachment[]> {
  const { data } = await supabase.from("support_attachments").select("id, message_id, file_name, mime_type, size_bytes")
    .eq("ticket_id", ticketId).eq("status", "ready").order("created_at");
  return data ?? [];
}
