"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, requireStaff } from "@/server/auth";
import { deleteOwnFile } from "@/server/files";
import type { ActionState } from "@/lib/action-state";
import { ANNOTATION_KINDS, COLORS } from "@/lib/video";

const uuid = z.string().uuid();
const analysisPath = (id: string) => `/app/videoanalyse/${id}`;

// ---------------------------------------------------------------- Videoanalyse
export async function createAnalysisAction(input: { clientId: string; title: string; videoFileId: string }): Promise<ActionState> {
  const { membership } = await requirePermission("training.manage");
  const parsed = z.object({ clientId: uuid, title: z.string().trim().min(1).max(160), videoFileId: uuid }).safeParse(input);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("video_analyses").insert({
    id, organization_id: membership.organizationId, client_id: parsed.data.clientId, title: parsed.data.title, video_file_id: parsed.data.videoFileId,
  });
  if (error) {
    await deleteOwnFile(supabase, parsed.data.videoFileId);
    return { error: "errors.forbidden" };
  }
  revalidatePath("/app/videos");
  return { ok: true, data: { id } };
}

export async function setCompareVideoAction(input: { id: string; fileId: string | null }): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z.object({ id: uuid, fileId: uuid.nullable() }).safeParse(input);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: prev } = await supabase.from("video_analyses").select("compare_file_id").eq("id", parsed.data.id).maybeSingle();
  const { error } = await supabase.from("video_analyses").update({ compare_file_id: parsed.data.fileId }).eq("id", parsed.data.id);
  if (error) return { error: "errors.forbidden" };
  if (prev?.compare_file_id && prev.compare_file_id !== parsed.data.fileId) {
    // Nur die eigene Vergleichsdatei entfernen; nicht mehr referenzierte fremde Dateien bleiben beim Kunden
    const { count } = await supabase.from("video_analyses").select("id", { count: "exact", head: true }).or(`video_file_id.eq.${prev.compare_file_id},compare_file_id.eq.${prev.compare_file_id}`);
    if (!count) await deleteOwnFile(supabase, prev.compare_file_id);
  }
  revalidatePath(analysisPath(parsed.data.id));
  return { ok: true };
}

const pointSchema = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
const annotationSchema = z.object({
  analysisId: uuid,
  track: z.enum(["main", "compare"]),
  t_start: z.number().min(0).max(86_399),
  t_end: z.number().min(0).max(86_399).nullable(),
  kind: z.enum(ANNOTATION_KINDS),
  points: z.array(pointSchema).max(400),
  color: z.enum(COLORS),
  body: z.string().trim().max(2000).nullable(),
  audio_file_id: uuid.nullable(),
}).refine((a) => a.t_end == null || a.t_end >= a.t_start);

export async function addAnnotationAction(input: z.input<typeof annotationSchema>): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = annotationSchema.safeParse(input);
  if (!parsed.success) return { error: "errors.validation" };
  const { analysisId, ...a } = parsed.data;
  const supabase = await createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("video_annotations").insert({
    id, analysis_id: analysisId, ...a, body: a.body || null,
    // organization_id / client_id setzt der Trigger aus der Analyse
    organization_id: "00000000-0000-0000-0000-000000000000", client_id: "00000000-0000-0000-0000-000000000000",
  });
  if (error) {
    if (a.audio_file_id) await deleteOwnFile(supabase, a.audio_file_id);
    return { error: "videoAnalysis.errors.save" };
  }
  return { ok: true, data: { id } };
}

export async function deleteAnnotationAction(id: string): Promise<ActionState> {
  await requirePermission("training.manage");
  if (!uuid.safeParse(id).success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data } = await supabase.from("video_annotations").delete().eq("id", id).select("audio_file_id");
  if (!data?.length) return { error: "errors.forbidden" };
  if (data[0].audio_file_id) await deleteOwnFile(supabase, data[0].audio_file_id);
  return { ok: true };
}

export async function saveAnalysisAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z.object({ id: uuid, title: z.string().trim().min(1).max(160), summary: z.string().trim().max(8000).optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("video_analyses").update({ title: parsed.data.title, summary: parsed.data.summary || null }).eq("id", parsed.data.id);
  if (error) return { error: "errors.forbidden" };
  revalidatePath(analysisPath(parsed.data.id));
  return { ok: true, message: "videoAnalysis.saved" };
}

export async function setAnalysisStatusAction(form: FormData) {
  await requirePermission("training.manage");
  const id = uuid.parse(form.get("id"));
  const status = z.enum(["draft", "shared"]).parse(form.get("status"));
  const supabase = await createClient();
  await supabase.from("video_analyses").update({ status }).eq("id", id);
  revalidatePath(analysisPath(id));
  revalidatePath("/app/videos");
}

export async function deleteAnalysisAction(form: FormData) {
  await requirePermission("training.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data: a } = await supabase.from("video_analyses").select("video_file_id, compare_file_id").eq("id", id).maybeSingle();
  const { data: audios } = await supabase.from("video_annotations").select("audio_file_id").eq("analysis_id", id).not("audio_file_id", "is", null);
  const { error } = await supabase.from("video_analyses").delete().eq("id", id);
  if (!error && a) {
    // Eigene Dateien werden mit gelöscht; vom Kunden hochgeladene Originale bleiben in dessen Bereich
    for (const f of [a.video_file_id, a.compare_file_id, ...(audios ?? []).map((x) => x.audio_file_id)]) if (f) await deleteOwnFile(supabase, f);
  }
  revalidatePath("/app/videos");
  redirect("/app/videos");
}

// ---------------------------------------------------------------- Bildschirmaufnahmen
const recordingSchema = z.object({
  clientId: uuid, fileId: uuid, title: z.string().trim().min(1).max(160), message: z.string().trim().max(4000).optional(),
  durationS: z.number().int().min(1).max(3600).optional(),
  contextType: z.enum(["checkin", "program", "nutrition_plan"]).nullable(), contextId: uuid.nullable(),
});

export async function createRecordingAction(input: z.input<typeof recordingSchema>): Promise<ActionState> {
  const { membership } = await requireStaff();
  const parsed = recordingSchema.safeParse(input);
  if (!parsed.success || (parsed.data.contextType == null) !== (parsed.data.contextId == null)) return { error: "errors.validation" };
  const d = parsed.data;
  const supabase = await createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("screen_recordings").insert({
    id, organization_id: membership.organizationId, client_id: d.clientId, file_id: d.fileId, title: d.title, message: d.message || null,
    duration_s: d.durationS ?? null, context_type: d.contextType, context_id: d.contextId,
  });
  if (error) {
    await deleteOwnFile(supabase, d.fileId);
    return { error: error.message.includes("invalid_context") ? "recorder.errors.context" : "errors.forbidden" };
  }
  revalidatePath("/app/videos");
  return { ok: true, data: { id } };
}

export async function sendRecordingAction(form: FormData) {
  await requireStaff();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("screen_recordings").update({ status: "sent" }).eq("id", id);
  revalidatePath(`/app/videos/aufnahme/${id}`);
  revalidatePath("/app/videos");
}

export async function deleteRecordingAction(form: FormData) {
  await requireStaff();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("screen_recordings").delete().eq("id", id).select("file_id");
  if (data?.[0]?.file_id) await deleteOwnFile(supabase, data[0].file_id);
  revalidatePath("/app/videos");
  redirect("/app/videos?tab=aufnahmen");
}
