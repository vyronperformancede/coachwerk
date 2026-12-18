"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { DEFAULT_TEMPLATE_PRESETS, PRESETS, presetQuestion, templateSchema, type Question } from "@/lib/checkins/questions";
import { requestTime } from "@/lib/time";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function dbError(message: string | undefined): string {
  if (!message) return "errors.generic";
  if (message.includes("forbidden") || message.includes("not_allowed") || message.includes("42501")) return "errors.forbidden";
  if (message.includes("questions_invalid")) return "checkins.editor.noQuestions";
  return "errors.generic";
}

const revalidateCheckin = (id?: string, clientId?: string) => {
  revalidatePath("/app/check-ins");
  if (id) revalidatePath(`/app/check-ins/${id}`);
  if (clientId) revalidatePath(`/app/kunden/${clientId}`);
};

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------

export async function saveCheckinTemplateAction(payload: unknown): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { membership } = await requirePermission("checkins.manage");
  const parsed = templateSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: (parsed.error.issues[0]?.message as string)?.startsWith("checkins.") ? parsed.error.issues[0].message : "errors.validation" };
  const { id, name, description, questions } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_checkin_template", {
    p_org: membership.organizationId, p_template: (id ?? null) as unknown as string, p_name: name, p_description: description,
    p_questions: questions as unknown as Json,
  });
  if (error || !data) return { ok: false, error: dbError(error?.message) };
  revalidatePath("/app/check-ins");
  return { ok: true, id: data };
}

export async function createStandardTemplateAction() {
  const { membership } = await requirePermission("checkins.manage");
  const { t } = await getT();
  const keys = new Set<string>();
  const questions: Question[] = DEFAULT_TEMPLATE_PRESETS.map((pid) => {
    const preset = PRESETS.find((p) => p.id === pid)!;
    const q = presetQuestion(preset, t(`checkins.presets.${pid}` as MessageKey), keys);
    keys.add(q.key);
    if (preset.kind === "scale") q.config = { ...q.config, minLabel: t("checkins.scaleLow"), maxLabel: t("checkins.scaleHigh") };
    return q;
  });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_checkin_template", {
    p_org: membership.organizationId, p_template: null as unknown as string, p_name: t("checkins.templates.standardName"), p_description: "",
    p_questions: questions as unknown as Json,
  });
  if (error || !data) redirect("/app/check-ins?tab=templates&error=1");
  redirect(`/app/check-ins/vorlagen/${data}`);
}

export async function archiveCheckinTemplateAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const restore = form.get("restore") === "1";
  const supabase = await createClient();
  await supabase.from("checkin_templates").update({ archived_at: restore ? null : new Date().toISOString() }).eq("id", id);
  revalidatePath("/app/check-ins");
  redirect("/app/check-ins?tab=templates");
}

// ---------------------------------------------------------------------------
// Zeitpläne und Einzelanforderung
// ---------------------------------------------------------------------------

export async function saveScheduleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requirePermission("checkins.manage");
  const parsed = z.object({
    clientId: uuid, templateId: uuid, interval: z.enum(["7", "14", "28", "custom"]),
    customDays: z.coerce.number().int().min(1).max(120).optional(), start_date: isoDate,
  }).safeParse({
    clientId: form.get("clientId"), templateId: form.get("templateId"), interval: form.get("interval"),
    customDays: form.get("customDays") || undefined, start_date: form.get("start_date"),
  });
  if (!parsed.success) return { error: "errors.validation" };
  const days = parsed.data.interval === "custom" ? parsed.data.customDays : Number(parsed.data.interval);
  if (!days) return { error: "errors.validation", fieldErrors: { customDays: "errors.validation" } };
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("organization_id").eq("id", parsed.data.clientId).maybeSingle();
  if (!client) return { error: "errors.forbidden" };
  const { error } = await supabase.from("checkin_schedules").insert({
    organization_id: client.organization_id, client_id: parsed.data.clientId, template_id: parsed.data.templateId,
    interval_days: days, start_date: parsed.data.start_date, created_by: user.id,
  });
  if (error) return { error: dbError(error.message) };
  // Falls der erste Termin heute oder in der Vergangenheit liegt, sofort erzeugen
  await supabase.rpc("sync_due_checkins", { p_client: parsed.data.clientId });
  revalidateCheckin(undefined, parsed.data.clientId);
  return { ok: true, message: "common.savedSuccess" };
}

export async function toggleScheduleAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("checkin_schedules").update({ active: form.get("active") === "1" }).eq("id", id);
  revalidateCheckin(undefined, clientId);
}

export async function requestCheckinAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("checkins.manage");
  const parsed = z.object({ clientId: uuid, templateId: uuid }).safeParse({ clientId: form.get("clientId"), templateId: form.get("templateId") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("organizations(timezone)").eq("id", parsed.data.clientId).maybeSingle();
  const tz = (client?.organizations as { timezone: string } | null)?.timezone ?? "Europe/Berlin";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(requestTime()));
  const { error } = await supabase.rpc("request_checkin", { p_client: parsed.data.clientId, p_template: parsed.data.templateId, p_due: today });
  if (error) return { error: dbError(error.message) };
  revalidateCheckin(undefined, parsed.data.clientId);
  return { ok: true, message: "checkins.schedule.requested" };
}

// ---------------------------------------------------------------------------
// Bearbeitung
// ---------------------------------------------------------------------------

export async function setCheckinStatusAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const status = z.enum(["open", "reviewed", "completed"]).parse(form.get("status"));
  const supabase = await createClient();
  await supabase.from("checkins").update({ status }).eq("id", id);
  revalidateCheckin(id);
}

export async function setFollowupAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("checkins").update({ needs_followup: form.get("value") === "1" }).eq("id", id);
  revalidateCheckin(id);
}

export async function deleteOpenCheckinAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("checkins").delete().eq("id", id).eq("status", "open").select("client_id");
  revalidateCheckin(undefined, data?.[0]?.client_id);
  redirect("/app/check-ins");
}

async function loadCheckin(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("checkins").select("id, organization_id, client_id").eq("id", id).maybeSingle();
  return { supabase, checkin: data };
}

export async function addCheckinFeedbackAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requirePermission("checkins.manage");
  const parsed = z.object({ checkinId: uuid, body: z.string().trim().min(1).max(8000) }).safeParse({ checkinId: form.get("checkinId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const { supabase, checkin } = await loadCheckin(parsed.data.checkinId);
  if (!checkin) return { error: "errors.forbidden" };
  const { error } = await supabase.from("checkin_feedback").insert({
    organization_id: checkin.organization_id, checkin_id: checkin.id, client_id: checkin.client_id, author_id: user.id, kind: "text", body: parsed.data.body,
  });
  if (error) return { error: dbError(error.message) };
  revalidateCheckin(checkin.id);
  return { ok: true };
}

/** Audio-/Video-Feedback: Datei wurde zuvor über /api/files/upload gespeichert. */
export async function addMediaFeedbackAction(checkinId: string, fileId: string, kind: "audio" | "video"): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requirePermission("checkins.manage");
  const parsed = z.object({ checkinId: uuid, fileId: uuid, kind: z.enum(["audio", "video"]) }).safeParse({ checkinId, fileId, kind });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { supabase, checkin } = await loadCheckin(parsed.data.checkinId);
  if (!checkin) return { ok: false, error: "errors.forbidden" };
  const { error } = await supabase.from("checkin_feedback").insert({
    organization_id: checkin.organization_id, checkin_id: checkin.id, client_id: checkin.client_id, author_id: user.id,
    kind: parsed.data.kind, file_id: parsed.data.fileId,
  });
  if (error) return { ok: false, error: dbError(error.message) };
  revalidateCheckin(checkin.id);
  return { ok: true };
}

export async function deleteFeedbackAction(form: FormData) {
  await requirePermission("checkins.manage");
  const id = uuid.parse(form.get("id"));
  const checkinId = uuid.parse(form.get("checkinId"));
  const supabase = await createClient();
  await supabase.from("checkin_feedback").delete().eq("id", id);
  revalidateCheckin(checkinId);
}

export async function createTaskFromCheckinAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requirePermission("checkins.manage");
  const parsed = z.object({
    checkinId: uuid, title: z.string().trim().min(1).max(200), audience: z.enum(["team", "client"]), due: isoDate.optional(),
  }).safeParse({ checkinId: form.get("checkinId"), title: form.get("title"), audience: form.get("audience"), due: form.get("due") || undefined });
  if (!parsed.success) return { error: "errors.validation" };
  const { supabase, checkin } = await loadCheckin(parsed.data.checkinId);
  if (!checkin) return { error: "errors.forbidden" };
  const { error } = await supabase.from("tasks").insert({
    id: randomUUID(), organization_id: checkin.organization_id, client_id: checkin.client_id, created_by: user.id,
    assignee_user_id: parsed.data.audience === "team" ? user.id : null, audience: parsed.data.audience,
    title: parsed.data.title, due_at: parsed.data.due ? `${parsed.data.due}T12:00:00Z` : null,
    source_type: "checkin", source_id: checkin.id,
  });
  if (error) return { error: dbError(error.message) };
  revalidateCheckin(checkin.id, checkin.client_id);
  return { ok: true, message: "checkins.review.taskCreated" };
}

// ---------------------------------------------------------------------------
// Schnellmodus (Runde 3): Feedback senden und Status setzen in einem Schritt
// ---------------------------------------------------------------------------

const quickSchema = z.object({
  id: uuid,
  body: z.string().trim().max(8000),
  status: z.enum(["reviewed", "completed"]),
  followup: z.boolean().optional(),
});

/** Schnellmodus: optional Text-Feedback, dann „gesehen“ oder „abgeschlossen“ (und Nachfassen-Markierung). */
export async function quickCheckinAction(payload: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const { user } = await requirePermission("checkins.manage");
  const p = quickSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const { supabase, checkin } = await loadCheckin(p.data.id);
  if (!checkin) return { ok: false, error: "errors.forbidden" };
  if (p.data.body) {
    const { error } = await supabase.from("checkin_feedback").insert({
      organization_id: checkin.organization_id, checkin_id: checkin.id, client_id: checkin.client_id, author_id: user.id, kind: "text", body: p.data.body,
    });
    if (error) return { ok: false, error: dbError(error.message) };
  }
  const patch: { status: "reviewed" | "completed"; needs_followup?: boolean } = { status: p.data.status };
  if (p.data.followup !== undefined) patch.needs_followup = p.data.followup;
  const { error } = await supabase.from("checkins").update(patch).eq("id", checkin.id);
  if (error) return { ok: false, error: dbError(error.message) };
  revalidateCheckin(checkin.id, checkin.client_id);
  return { ok: true };
}
