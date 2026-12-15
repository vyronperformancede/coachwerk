"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission, requireUser } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { deleteOwnFile } from "@/server/files";
import { MEAL_SLOTS } from "@/lib/validation/nutrition";
import type { ActionState } from "@/lib/action-state";

/**
 * Mahlzeitenfotos im Ernährungstagebuch.
 * Ablauf: Foto im Browser verkleinern → /api/files/upload (Zweck meal_photo, EXIF entfernt) → hier mit Tag/Mahlzeit verknüpfen.
 * Autorisierung zusätzlich per RLS und Triggern (supabase/migrations/20261212006210_meal_photos.sql).
 */
type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const note = z.string().trim().max(500);
const body = z.string().trim().min(1).max(1000);

function refresh(clientId?: string) {
  revalidatePath("/kunde/ernaehrung");
  if (clientId) {
    revalidatePath(`/app/kunden/${clientId}`);
    revalidatePath(`/app/kunden/${clientId}/mahlzeitenfotos`);
  }
}

/** Persönlicher Bereich ohne Ernährungsfunktion im Tarif darf nichts speichern (wie das Tagebuch selbst). */
async function clientContext() {
  const ctx = await requireClient();
  if (ctx.membership.kind === "personal" && !(await loadOrgFeatures(ctx.membership.organizationId)).has("nutrition")) return null;
  return ctx;
}

export async function addMealPhotoAction(input: { fileId: string; date: string; slot: string; note: string }): Promise<Result> {
  const ctx = await clientContext();
  const supabase = await createClient();
  const parsed = z.object({ fileId: uuid, date: isoDate, slot: z.enum(MEAL_SLOTS), note }).safeParse(input);
  if (!ctx || !parsed.success) {
    if (parsed.success) await deleteOwnFile(supabase, parsed.data.fileId);
    return { ok: false, error: ctx ? "errors.validation" : "errors.forbidden" };
  }
  const { error } = await supabase.from("meal_photos").insert({
    id: randomUUID(), organization_id: ctx.membership.organizationId, client_id: ctx.clientId, file_id: parsed.data.fileId,
    log_date: parsed.data.date, slot: parsed.data.slot, note: parsed.data.note || null,
  });
  if (error) {
    // Datei nicht verwaist liegen lassen
    await deleteOwnFile(supabase, parsed.data.fileId);
    return { ok: false, error: "errors.forbidden" };
  }
  refresh(ctx.clientId);
  return { ok: true };
}

export async function updateMealPhotoAction(input: { id: string; slot: string; note: string }): Promise<Result> {
  const ctx = await clientContext();
  const parsed = z.object({ id: uuid, slot: z.enum(MEAL_SLOTS), note }).safeParse(input);
  if (!ctx || !parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meal_photos").update({ slot: parsed.data.slot, note: parsed.data.note || null })
    .eq("id", parsed.data.id).eq("client_id", ctx.clientId).select("id");
  if (error || !data?.length) return { ok: false, error: "errors.forbidden" };
  refresh(ctx.clientId);
  return { ok: true };
}

/** Foto löschen: Datei (Speicher + Metadaten) entfernen; Foto und Kommentare folgen per Kaskade. */
export async function deleteMealPhotoAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data } = await supabase.from("meal_photos").select("file_id").eq("id", id).eq("client_id", clientId).maybeSingle();
  if (!data) return { ok: false, error: "errors.forbidden" };
  if (!(await deleteOwnFile(supabase, data.file_id))) {
    // z. B. Datei nicht selbst hochgeladen: zumindest den Eintrag entfernen
    const del = await supabase.from("meal_photos").delete().eq("id", id).select("id");
    if (!del.data?.length) return { ok: false, error: "errors.forbidden" };
  }
  refresh(clientId);
  return { ok: true };
}

/** Kunde antwortet auf einen Kommentar bzw. stellt eine Frage zum Foto. */
export async function addMealPhotoReplyAction(input: { photoId: string; body: string }): Promise<Result> {
  const { clientId } = await requireClient();
  const parsed = z.object({ photoId: uuid, body }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: photo } = await supabase.from("meal_photos").select("organization_id, client_id").eq("id", parsed.data.photoId).eq("client_id", clientId).maybeSingle();
  if (!photo) return { ok: false, error: "errors.forbidden" };
  const { error } = await supabase.from("meal_photo_comments").insert({ photo_id: parsed.data.photoId, organization_id: photo.organization_id, client_id: photo.client_id, body: parsed.data.body });
  if (error) return { ok: false, error: "errors.forbidden" };
  refresh(clientId);
  return { ok: true };
}

/** Coach kommentiert ein Mahlzeitenfoto (Formular, Kundenakte). */
export async function addMealPhotoCommentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("nutrition.manage");
  const parsed = z.object({ photoId: uuid, body }).safeParse({ photoId: form.get("photoId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: photo } = await supabase.from("meal_photos").select("client_id").eq("id", parsed.data.photoId).eq("organization_id", membership.organizationId).maybeSingle();
  if (!photo) return { error: "errors.forbidden" };
  const { error } = await supabase.from("meal_photo_comments").insert({ photo_id: parsed.data.photoId, organization_id: membership.organizationId, client_id: photo.client_id, body: parsed.data.body });
  if (error) return { error: "errors.forbidden" };
  refresh(photo.client_id);
  return { ok: true, message: "mealPhotos.commentSent" };
}

/** Eigenen Kommentar löschen (Coach oder Kunde). */
export async function deleteMealPhotoCommentAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data } = await supabase.from("meal_photo_comments").delete().eq("id", id).eq("author_id", user.id).select("client_id");
  if (!data?.length) return { ok: false, error: "errors.forbidden" };
  refresh(data[0].client_id);
  return { ok: true };
}
