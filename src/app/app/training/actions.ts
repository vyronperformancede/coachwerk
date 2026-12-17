"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { removeExerciseVideo } from "@/server/exercise-videos";
import { requirePermission, requireStaff } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { assignmentSchema, exerciseFormSchema, programStructureSchema, type Muscle } from "@/lib/validation/training";
import { getLocale } from "@/i18n/server";
import { exerciseName, exerciseTexts } from "@/lib/exercise-name";

const uuid = z.string().uuid();

/** Übersetzt bekannte Datenbankfehler in i18n-Schlüssel. */
function dbError(message: string | undefined): string {
  if (!message) return "errors.generic";
  if (message.includes("version_not_draft")) return "errors.versionNotDraft";
  if (message.includes("version_empty")) return "training.editor.emptyVersion";
  if (message.includes("exercise_not_allowed") || message.includes("forbidden")) return "errors.forbidden";
  return "errors.generic";
}

// ---------------------------------------------------------------------------
// Programme
// ---------------------------------------------------------------------------

export async function createProgramAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("training.manage");
  const parsed = z
    .object({ name: z.string().trim().min(1).max(120), description: z.string().trim().max(4000).optional(), template: z.enum(["0", "1"]) })
    .safeParse({ name: form.get("name"), description: form.get("description") ?? undefined, template: form.get("template") ?? "0" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { name: "errors.validation" } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workout_program", {
    p_org: membership.organizationId,
    p_name: parsed.data.name,
    p_is_template: parsed.data.template === "1",
    p_description: parsed.data.description || undefined,
  });
  if (error || !data) return { error: dbError(error?.message) };
  redirect(`/app/training/${data}`);
}

export async function updateProgramMetaAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z
    .object({ id: uuid, name: z.string().trim().min(1).max(120), description: z.string().trim().max(4000), goal: z.string().trim().max(200) })
    .safeParse({ id: form.get("id"), name: form.get("name"), description: form.get("description") ?? "", goal: form.get("goal") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_programs")
    .update({ name: parsed.data.name, description: parsed.data.description || null, goal: parsed.data.goal || null })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) return { error: "errors.forbidden" };
  revalidatePath(`/app/training/${parsed.data.id}`);
  return { ok: true, message: "common.savedSuccess" };
}

/** Autosave des Entwurfs. Wird vom Builder (Client) mit JSON aufgerufen. */
export async function saveProgramStructureAction(versionId: string, structure: unknown): Promise<{ ok: boolean; error?: string }> {
  await requirePermission("training.manage");
  const id = uuid.safeParse(versionId);
  const parsed = programStructureSchema.safeParse(structure);
  if (!id.success || !parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_program_structure", { p_version: id.data, p_structure: parsed.data as unknown as Json });
  if (error) return { ok: false, error: dbError(error.message) };
  return { ok: true };
}

export async function publishVersionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z
    .object({ versionId: uuid, programId: uuid, effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(500) })
    .safeParse({ versionId: form.get("versionId"), programId: form.get("programId"), effective_from: form.get("effective_from"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_program_version", {
    p_version: parsed.data.versionId,
    p_effective_from: parsed.data.effective_from,
    p_note: parsed.data.note || undefined,
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/app/training/${parsed.data.programId}`);
  redirect(`/app/training/${parsed.data.programId}?published=1`);
}

export async function createDraftAction(form: FormData) {
  await requirePermission("training.manage");
  const programId = uuid.parse(form.get("programId"));
  const supabase = await createClient();
  await supabase.rpc("create_program_draft", { p_program: programId });
  revalidatePath(`/app/training/${programId}`);
  redirect(`/app/training/${programId}`);
}

export async function duplicateProgramAction(form: FormData) {
  const { t } = await import("@/i18n/server").then((m) => m.getT());
  await requirePermission("training.manage");
  const programId = uuid.parse(form.get("programId"));
  const asTemplate = form.get("template") === "1";
  const supabase = await createClient();
  const { data: program } = await supabase.from("workout_programs").select("name").eq("id", programId).single();
  if (!program) redirect("/app/training");
  const name = `${program.name} ${asTemplate ? "" : t("training.editor.copySuffix")}`.trim().slice(0, 120);
  const { data } = await supabase.rpc("duplicate_workout_program", { p_program: programId, p_name: name, p_is_template: asTemplate });
  revalidatePath("/app/training");
  redirect(data ? `/app/training/${data}` : "/app/training");
}

export async function archiveProgramAction(form: FormData) {
  await requirePermission("training.manage");
  const programId = uuid.parse(form.get("programId"));
  const supabase = await createClient();
  await supabase.from("workout_programs").update({ archived_at: new Date().toISOString() }).eq("id", programId);
  revalidatePath("/app/training");
  redirect("/app/training");
}

// ---------------------------------------------------------------------------
// Übungen
// ---------------------------------------------------------------------------

export interface ExerciseHit {
  id: string;
  name: string;
  primary_muscle: Muscle;
  equipment: string;
  measure: string;
  custom: boolean;
}

/** Suche für den Übungs-Picker im Builder. */
export async function searchExercisesAction(query: string, muscle: string | null): Promise<ExerciseHit[]> {
  const { membership } = await requireStaff();
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  let req = supabase
    .from("exercises")
    .select("id, name_de, name_en, name_tr, primary_muscle, equipment, measure, organization_id")
    .is("archived_at", null)
    .or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`);
  const q = query.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
  if (q) req = req.or(`name_de.ilike.%${q}%,name_en.ilike.%${q}%,name_tr.ilike.%${q}%`);
  const m = z.enum(["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "full_body", "mobility", "cardio", "rehab_general"]).safeParse(muscle);
  if (m.success) req = req.eq("primary_muscle", m.data);
  const { data } = await req.order(locale === "de" ? "name_de" : locale === "tr" ? "name_tr" : "name_en").limit(40);
  return (data ?? []).map((e) => ({
    id: e.id, name: exerciseName(e, locale), primary_muscle: e.primary_muscle, equipment: e.equipment, measure: e.measure, custom: e.organization_id !== null,
  }));
}

/** Beschreibung, Ausführung und häufige Fehler einer Übung in der Sprache der Oberfläche (Info-Knopf in der Übungsauswahl). */
export async function exerciseInfoForStaffAction(exerciseId: string): Promise<{ description: string | null; instructions: string[]; mistakes: string[]; rehab: boolean } | null> {
  const { membership } = await requireStaff();
  if (!z.string().uuid().safeParse(exerciseId).success) return null;
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  const { data: ex } = await supabase.from("exercises")
    .select("primary_muscle, description, description_en, description_tr, instructions, instructions_en, instructions_tr, common_mistakes, common_mistakes_en, common_mistakes_tr")
    .eq("id", exerciseId).or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`).maybeSingle();
  if (!ex) return null;
  return { ...exerciseTexts(ex, locale), rehab: ex.primary_muscle === "rehab_general" || ex.primary_muscle === "mobility" };
}

function readExerciseForm(form: FormData) {
  return {
    name_de: form.get("name_de") ?? "",
    name_en: form.get("name_en") ?? undefined,
    name_tr: form.get("name_tr") ?? undefined,
    primary_muscle: form.get("primary_muscle"),
    secondary_muscles: form.getAll("secondary_muscles"),
    equipment: form.get("equipment"),
    difficulty: form.get("difficulty") ?? "2",
    measure: form.get("measure"),
    is_unilateral: form.get("is_unilateral") === "on",
    description: form.get("description") ?? undefined,
    instructions: form.get("instructions") ?? undefined,
    common_mistakes: form.get("common_mistakes") ?? undefined,
    tags: form.get("tags") ?? undefined,
    video_url: form.get("video_url") ?? undefined,
  };
}

export async function saveExerciseAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("exercises.manage");
  const parsed = exerciseFormSchema.safeParse(readExerciseForm(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.path[0] === "name_de" ? "errors.nameRequired" : "errors.validation";
    return { error: "errors.validation", fieldErrors };
  }
  const { video_url, ...fields } = parsed.data;
  const existingId = form.get("id") ? uuid.parse(form.get("id")) : null;
  const supabase = await createClient();
  const id = existingId ?? crypto.randomUUID();

  if (existingId) {
    const { data, error } = await supabase.from("exercises").update(fields).eq("id", id).not("organization_id", "is", null).select("id");
    if (error || !data?.length) return { error: "errors.forbidden" };
  } else {
    const { error } = await supabase
      .from("exercises")
      .insert({ ...fields, id, organization_id: membership.organizationId, source: "custom", created_by: user.id });
    if (error) return { error: "errors.generic" };
  }

  // Video-Link (eigene Übung): genau ein Link-Eintrag
  await supabase.from("exercise_media").delete().eq("exercise_id", id).eq("kind", "video_url");
  if (video_url) {
    await supabase.from("exercise_media").insert({ exercise_id: id, organization_id: membership.organizationId, kind: "video_url", url: video_url });
  }
  revalidatePath("/app/training/uebungen");
  redirect(`/app/training/uebungen/${id}?saved=1`);
}

export async function archiveExerciseAction(form: FormData) {
  await requirePermission("exercises.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("exercises").update({ archived_at: new Date().toISOString() }).eq("id", id).not("organization_id", "is", null);
  revalidatePath("/app/training/uebungen");
  redirect("/app/training/uebungen");
}

// ---------------------------------------------------------------------------
// Zuweisung an Kunden
// ---------------------------------------------------------------------------

export async function assignProgramAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const parsed = assignmentSchema.safeParse({
    clientId: form.get("clientId"),
    programId: form.get("programId"),
    start_date: form.get("start_date"),
    end_date: form.get("end_date") ?? "",
    repeat: form.get("repeat") === "on",
    individual: form.get("individual") === "on",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = "errors.validation";
    return { error: "errors.validation", fieldErrors };
  }
  const a = parsed.data;
  const supabase = await createClient();

  let programId = a.programId;
  if (a.individual) {
    const [{ data: program }, { data: client }] = await Promise.all([
      supabase.from("workout_programs").select("name").eq("id", a.programId).single(),
      supabase.from("clients").select("first_name, last_name").eq("id", a.clientId).single(),
    ]);
    if (!program || !client) return { error: "errors.forbidden" };
    const name = `${program.name} – ${client.first_name} ${client.last_name ?? ""}`.trim().slice(0, 120);
    const { data: copy, error } = await supabase.rpc("duplicate_workout_program", {
      p_program: a.programId, p_name: name, p_is_template: false, p_client: a.clientId,
    });
    if (error || !copy) return { error: dbError(error?.message) };
    // Kopie direkt veröffentlichen, damit der Kunde sie sehen kann
    const { data: ver } = await supabase.from("workout_program_versions").select("id").eq("program_id", copy).eq("status", "draft").single();
    if (ver) {
      const { error: pubErr } = await supabase.rpc("publish_program_version", { p_version: ver.id, p_effective_from: a.start_date });
      if (pubErr) return { error: dbError(pubErr.message) };
    }
    programId = copy;
  } else {
    const { count } = await supabase
      .from("workout_program_versions")
      .select("id", { count: "exact", head: true })
      .eq("program_id", programId)
      .neq("status", "draft");
    if (!count) return { error: "training.assign.noPublished" };
  }

  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("program_assignments").insert({
    organization_id: membership.organizationId,
    program_id: programId,
    client_id: a.clientId,
    start_date: a.start_date,
    end_date: a.end_date,
    repeat: a.repeat,
    status: a.start_date > today ? "scheduled" : "active",
    assigned_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  await supabase.rpc("log_event", {
    p_org: membership.organizationId, p_action: "program.assigned", p_entity_type: "client", p_entity_id: a.clientId, p_metadata: { program_id: programId },
  });
  revalidatePath(`/app/kunden/${a.clientId}`);
  return { ok: true, message: "training.assign.assigned" };
}

export async function endAssignmentAction(form: FormData) {
  await requirePermission("training.manage");
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase
    .from("program_assignments")
    .update({ status: "cancelled" })
    .eq("id", id);
  revalidatePath(`/app/kunden/${clientId}`);
}

// ---------------------------------------------------------------------------
// Übungsalternativen und eigene Übungsvideos
// ---------------------------------------------------------------------------

const alternativeSchema = z.object({ exerciseId: z.string().uuid(), alternativeId: z.string().uuid() });

/** Alternative zu einer Übung hinterlegen (gilt für die eigene Organisation, in beide Richtungen beim Tauschen). */
export async function addExerciseAlternativeAction(input: { exerciseId: string; alternativeId: string }): Promise<ActionState> {
  const { membership } = await requirePermission("exercises.manage");
  const parsed = alternativeSchema.safeParse(input);
  if (!parsed.success || parsed.data.exerciseId === parsed.data.alternativeId) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("exercise_alternatives").insert({
    exercise_id: parsed.data.exerciseId, alternative_id: parsed.data.alternativeId, organization_id: membership.organizationId,
  });
  if (error && error.code !== "23505") return { ok: false, error: error.message.includes("too_many") ? "trainingTools.swap.tooMany" : "errors.generic" };
  revalidatePath(`/app/training/uebungen/${parsed.data.exerciseId}`);
  return { ok: true };
}

export async function removeExerciseAlternativeAction(form: FormData) {
  const { membership } = await requirePermission("exercises.manage");
  const id = uuid.parse(form.get("id"));
  const exerciseId = uuid.parse(form.get("exerciseId"));
  const supabase = await createClient();
  await supabase.from("exercise_alternatives").delete().eq("id", id).eq("organization_id", membership.organizationId);
  revalidatePath(`/app/training/uebungen/${exerciseId}`);
}

/** Eigenes Übungsvideo löschen (Speicherobjekt + Eintrag). */
export async function deleteExerciseVideoAction(form: FormData) {
  const { membership } = await requirePermission("exercises.manage");
  const id = uuid.parse(form.get("id"));
  const exerciseId = uuid.parse(form.get("exerciseId"));
  const supabase = await createClient();
  const { data } = await supabase.from("exercise_media").select("id").eq("id", id).eq("organization_id", membership.organizationId).maybeSingle();
  if (data) await removeExerciseVideo(supabase, id);
  revalidatePath(`/app/training/uebungen/${exerciseId}`);
}
