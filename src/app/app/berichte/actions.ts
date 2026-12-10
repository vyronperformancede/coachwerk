"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { buildReportSnapshot, REPORT_SECTIONS } from "@/server/client-reports";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const templateSchema = z.object({
  id: uuid.optional().or(z.literal("")),
  name: z.string().trim().min(1).max(120),
  intro: z.string().trim().max(2000).optional(),
  sections: z.array(z.enum(REPORT_SECTIONS)).min(1),
  period_days: z.coerce.number().refine((v) => [7, 14, 28, 30].includes(v)),
  auto_generate: z.boolean(),
  weekday: z.coerce.number().int().min(0).max(6),
});

export async function saveReportTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("reports.view");
  const parsed = templateSchema.safeParse({
    id: form.get("id") ?? "", name: form.get("name"), intro: form.get("intro") ?? "", sections: form.getAll("sections"),
    period_days: form.get("period_days"), auto_generate: form.get("auto_generate") === "on", weekday: form.get("weekday"),
  });
  if (!parsed.success) return { error: "errors.validation" };
  const { id, ...v } = parsed.data;
  const supabase = await createClient();
  const row = { ...v, intro: v.intro || null };
  const { error } = id
    ? await supabase.from("report_templates").update(row).eq("id", id)
    : await supabase.from("report_templates").insert({ ...row, organization_id: membership.organizationId, created_by: user.id });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/berichte");
  return { ok: true, message: "weeklyReports.templateSaved" };
}

export async function archiveReportTemplateAction(form: FormData) {
  await requirePermission("reports.view");
  const supabase = await createClient();
  await supabase.from("report_templates").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/berichte");
}

const createSchema = z.object({ clientId: uuid, templateId: uuid.optional().or(z.literal("")), from: iso, to: iso, title: z.string().trim().min(1).max(160) });

export async function createReportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("progress.view");
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.to < parsed.data.from) return { error: "errors.validation" };
  const d = parsed.data;
  const supabase = await createClient();
  let sections: string[] = [...REPORT_SECTIONS];
  let intro: string | null = null;
  if (d.templateId) {
    const { data: tpl } = await supabase.from("report_templates").select("sections, intro").eq("id", d.templateId).maybeSingle();
    if (!tpl) return { error: "errors.forbidden" };
    sections = tpl.sections; intro = tpl.intro;
  }
  const snapshot = await buildReportSnapshot(d.clientId, d.from, d.to);
  if (!snapshot) return { error: "errors.forbidden" };
  const id = crypto.randomUUID();
  const { error } = await supabase.from("client_reports").insert({
    id, organization_id: membership.organizationId, client_id: d.clientId, template_id: d.templateId || null, title: d.title, intro, sections,
    period_from: d.from, period_to: d.to, data: snapshot as unknown as Json, data_generated_at: new Date().toISOString(), created_by: user.id,
  });
  if (error) return { error: error.code === "23505" ? "weeklyReports.duplicate" : "errors.forbidden" };
  redirect(`/app/berichte/${id}`);
}

export async function refreshReportDataAction(form: FormData) {
  await requirePermission("progress.view");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data: r } = await supabase.from("client_reports").select("client_id, period_from, period_to, status").eq("id", id).maybeSingle();
  if (!r || r.status !== "draft") return;
  const snapshot = await buildReportSnapshot(r.client_id, r.period_from, r.period_to);
  if (snapshot) await supabase.from("client_reports").update({ data: snapshot as unknown as Json, data_generated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath(`/app/berichte/${id}`);
}

export async function saveReportCommentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("progress.view");
  const parsed = z.object({ id: uuid, coach_comment: z.string().trim().max(8000), title: z.string().trim().min(1).max(160) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_reports").update({ coach_comment: parsed.data.coach_comment || null, title: parsed.data.title }).eq("id", parsed.data.id);
  if (error) return { error: error.message.includes("report_locked") ? "weeklyReports.locked" : "errors.forbidden" };
  revalidatePath(`/app/berichte/${parsed.data.id}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function setReportStatusAction(form: FormData) {
  await requirePermission("progress.view");
  const id = uuid.parse(form.get("id"));
  const status = z.enum(["draft", "approved", "sent"]).parse(form.get("status"));
  const supabase = await createClient();
  await supabase.from("client_reports").update({ status }).eq("id", id);
  revalidatePath(`/app/berichte/${id}`);
  revalidatePath("/app/berichte");
}

export async function deleteReportAction(form: FormData) {
  await requirePermission("progress.view");
  const supabase = await createClient();
  await supabase.from("client_reports").delete().eq("id", uuid.parse(form.get("id"))).eq("status", "draft");
  revalidatePath("/app/berichte");
  redirect("/app/berichte");
}
