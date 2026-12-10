"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { parseMoney } from "@/lib/money";
import { COURSE_ACCESS, COURSE_KINDS, parseQuiz } from "@/lib/courses";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";

const uuid = z.string().uuid();
const optUuid = z.union([z.literal(""), z.string().uuid()]).transform((v) => v || null);
const optText = (max: number) => z.string().trim().max(max).transform((v) => v || null);

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("course_empty")) return "courses.errors.empty";
  if (m.includes("program_unpublished")) return "courses.errors.programUnpublished";
  if (m.includes("quiz_invalid")) return "courses.errors.quiz";
  if (m.includes("courses_check") || m.includes("price_cents")) return "courses.errors.price";
  if (m.includes("duplicate key")) return "courses.errors.alreadyEnrolled";
  if (m.includes("mismatch")) return "errors.validation";
  return "errors.generic";
}

async function manage() {
  return requirePermission("library.manage");
}

export async function createCourseAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await manage();
  const parsed = z.object({ title: z.string().trim().min(1).max(160), kind: z.enum(COURSE_KINDS) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("courses").insert({ id, organization_id: membership.organizationId, ...parsed.data });
  if (error) return { error: mapError(error.message) };
  await supabase.from("course_modules").insert({ course_id: id, organization_id: membership.organizationId, title: parsed.data.kind === "program" ? "Woche 1" : "Kapitel 1" });
  redirect(`/app/kurse/${id}`);
}

export async function saveCourseAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await manage();
  const parsed = z.object({
    id: uuid, title: z.string().trim().min(1).max(160), kind: z.enum(COURSE_KINDS), summary: optText(500), description: optText(8000),
    access: z.enum(COURSE_ACCESS), billing: z.enum(["one_time", "monthly"]),
    duration_days: z.union([z.literal(""), z.coerce.number().int().min(1).max(3650)]).transform((v) => (v === "" ? null : v)),
    workout_program_id: optUuid, status: z.enum(["draft", "published", "archived"]),
  }).safeParse(Object.fromEntries(form));
  const price = parseMoney(form.get("price"));
  if (!parsed.success || price === "invalid") return { error: "errors.validation" };
  if (parsed.data.access === "paid" && (price == null || price < 100)) return { error: "courses.errors.price" };
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("courses").update({ ...values, price_cents: values.access === "paid" ? price : null }).eq("id", id);
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/app/kurse/${id}`);
  return { ok: true, message: "courses.saved" };
}

export async function deleteCourseAction(form: FormData) {
  await manage();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("courses").delete().eq("id", id).neq("status", "published");
  redirect("/app/kurse");
}

export async function saveModuleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await manage();
  const parsed = z.object({
    course: uuid, id: optUuid, title: z.string().trim().min(1).max(160),
    position: z.coerce.number().int().min(0).max(999), unlock_after_days: z.coerce.number().int().min(0).max(3650),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { course, id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("course_modules").update(values).eq("id", id).eq("course_id", course)
    : await supabase.from("course_modules").insert({ ...values, course_id: course, organization_id: membership.organizationId });
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/app/kurse/${course}`);
  return { ok: true, message: "courses.saved" };
}

export async function deleteModuleAction(form: FormData) {
  await manage();
  const course = uuid.parse(form.get("course"));
  const supabase = await createClient();
  await supabase.from("course_modules").delete().eq("id", uuid.parse(form.get("id"))).eq("course_id", course);
  revalidatePath(`/app/kurse/${course}`);
}

export async function saveLessonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await manage();
  const parsed = z.object({
    course: uuid, id: optUuid, module_id: uuid, title: z.string().trim().min(1).max(160), body: optText(50000),
    position: z.coerce.number().int().min(0).max(999), library_item_id: optUuid, prerequisite_lesson_id: optUuid,
    pass_percent: z.coerce.number().int().min(1).max(100).default(70), quiz: z.string().max(40000).default(""),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { course, id, quiz: quizText, ...values } = parsed.data;
  let quiz: Json | null = null; let answers: number[][] | null = null;
  if (quizText.trim()) {
    const q = parseQuiz(quizText);
    if (!q.ok) return { error: `courses.quizErrors.${q.error}` };
    quiz = q.quiz as unknown as Json; answers = q.answers;
  }
  if (!quiz && !values.body && !values.library_item_id) return { error: "courses.errors.lessonEmpty" };
  const supabase = await createClient();
  const lessonId = id ?? randomUUID();
  const row = { ...values, quiz, prerequisite_lesson_id: values.prerequisite_lesson_id === lessonId ? null : values.prerequisite_lesson_id };
  const { error } = id
    ? await supabase.from("course_lessons").update(row).eq("id", id).eq("course_id", course)
    : await supabase.from("course_lessons").insert({ ...row, id: lessonId, course_id: course, organization_id: membership.organizationId });
  if (error) return { error: mapError(error.message) };
  if (answers) {
    const { error: kErr } = await supabase.from("course_quiz_keys").upsert({ lesson_id: lessonId, organization_id: membership.organizationId, answers });
    if (kErr) return { error: mapError(kErr.message) };
  } else {
    await supabase.from("course_quiz_keys").delete().eq("lesson_id", lessonId);
  }
  revalidatePath(`/app/kurse/${course}`);
  if (!id) redirect(`/app/kurse/${course}`);
  return { ok: true, message: "courses.saved" };
}

export async function deleteLessonAction(form: FormData) {
  await manage();
  const course = uuid.parse(form.get("course"));
  const supabase = await createClient();
  await supabase.from("course_lessons").delete().eq("id", uuid.parse(form.get("id"))).eq("course_id", course);
  redirect(`/app/kurse/${course}`);
}

export async function grantAccessAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await manage();
  const parsed = z.object({ course: uuid, client: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("course_enrollments").select("id, status").eq("course_id", parsed.data.course).eq("client_id", parsed.data.client).maybeSingle();
  const { error } = existing
    ? await supabase.from("course_enrollments").update({ status: "active", access_until: null }).eq("id", existing.id)
    : await supabase.from("course_enrollments").insert({ course_id: parsed.data.course, client_id: parsed.data.client, organization_id: membership.organizationId, source: "manual", granted_by: user.id });
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/app/kurse/${parsed.data.course}`);
  return { ok: true, message: "courses.accessGranted" };
}

export async function endAccessAction(form: FormData) {
  await manage();
  const course = uuid.parse(form.get("course"));
  const supabase = await createClient();
  await supabase.from("course_enrollments").update({ status: "ended" }).eq("id", uuid.parse(form.get("id"))).eq("course_id", course);
  revalidatePath(`/app/kurse/${course}`);
}
