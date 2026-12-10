"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import type { AssessmentTest } from "@/lib/assessments";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const path = (clientId: string) => `/app/kunden/${clientId}/assessments`;

export async function createAssessmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const parsed = z.object({ clientId: uuid, templateId: uuid, performed_on: iso, title: z.string().trim().min(1).max(160) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: tpl } = await supabase.from("assessment_templates").select("tests").eq("id", parsed.data.templateId).is("archived_at", null).maybeSingle();
  if (!tpl) return { error: "errors.validation" };
  const id = crypto.randomUUID();
  const { error } = await supabase.from("assessments").insert({
    id, organization_id: membership.organizationId, client_id: parsed.data.clientId, template_id: parsed.data.templateId,
    title: parsed.data.title, tests: tpl.tests, performed_on: parsed.data.performed_on, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(path(parsed.data.clientId));
  redirect(`${path(parsed.data.clientId)}?a=${id}`);
}

export async function saveAssessmentResultsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z.object({ id: uuid, clientId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: a } = await supabase.from("assessments").select("id, tests").eq("id", parsed.data.id).maybeSingle();
  if (!a) return { error: "errors.forbidden" };
  const upserts: { assessment_id: string; test_key: string; value: number | null; note: string | null; organization_id: string; client_id: string }[] = [];
  const removals: string[] = [];
  for (const test of a.tests as unknown as AssessmentTest[]) {
    const raw = String(form.get(`v_${test.key}`) ?? "").trim().replace(",", ".");
    const note = String(form.get(`n_${test.key}`) ?? "").trim().slice(0, 1000) || null;
    if (!raw && !note) { removals.push(test.key); continue; }
    const value = raw ? Number(raw) : null;
    if (value != null && (!Number.isFinite(value) || Math.abs(value) >= 1_000_000)) return { error: "assessments.errors.value", fieldErrors: { [test.key]: "assessments.errors.value" } };
    // organization_id / client_id setzt der Konsistenz-Trigger aus dem Assessment
    upserts.push({ assessment_id: a.id, test_key: test.key, value, note, organization_id: "00000000-0000-0000-0000-000000000000", client_id: parsed.data.clientId });
  }
  if (upserts.length) {
    const { error } = await supabase.from("assessment_results").upsert(upserts);
    if (error) return { error: "errors.forbidden" };
  }
  if (removals.length) await supabase.from("assessment_results").delete().eq("assessment_id", a.id).in("test_key", removals);
  revalidatePath(path(parsed.data.clientId));
  return { ok: true, message: "assessments.resultsSaved" };
}

export async function saveAssessmentMetaAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("training.manage");
  const parsed = z.object({ id: uuid, clientId: uuid, title: z.string().trim().min(1).max(160), performed_on: iso, coach_comment: z.string().trim().max(8000).optional() })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("assessments").update({
    title: parsed.data.title, performed_on: parsed.data.performed_on, coach_comment: parsed.data.coach_comment || null,
    visible_to_client: form.get("visible_to_client") === "on",
  }).eq("id", parsed.data.id);
  if (error) return { error: "errors.forbidden" };
  revalidatePath(path(parsed.data.clientId));
  return { ok: true, message: "assessments.saved" };
}

export async function deleteAssessmentAction(form: FormData) {
  await requirePermission("training.manage");
  const id = uuid.parse(form.get("id")), clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("assessments").delete().eq("id", id);
  revalidatePath(path(clientId));
  redirect(path(clientId));
}
