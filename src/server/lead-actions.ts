"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadPublicForm, LEAD_STATUSES, QUESTION_KINDS, type LeadQuestion } from "@/server/leads";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/action-state";
import { planLimitError } from "@/lib/plan-limits";

const uuid = z.string().uuid();
const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const sourceSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,40}$/);
type Result = { ok: true } | { ok: false; error: string };

function revalidateLeads(id?: string) {
  revalidatePath("/app/interessenten");
  if (id) revalidatePath(`/app/interessenten/${id}`);
}

function mapSubmitError(message?: string): string {
  if (!message) return "errors.generic";
  if (message.includes("consent_required")) return "leads.public.errors.consent";
  if (message.includes("adult_required")) return "leads.public.errors.adult";
  if (message.includes("invalid_email")) return "errors.invalidEmail";
  if (message.includes("answer_required") || message.includes("answer_invalid") || message.includes("invalid_name")) return "errors.validation";
  if (message.includes("rate_limited")) return "errors.rateLimited";
  if (message.includes("not_found")) return "errors.notFound";
  return "errors.generic";
}

// ---------------------------------------------------------------------------
// Öffentliche Bewerbung (ohne Anmeldung)
// ---------------------------------------------------------------------------

/** Antworten anhand der Formularfragen aus dem Formular lesen und typisieren (Server prüft erneut). */
function readAnswers(questions: LeadQuestion[], form: FormData) {
  const answers: Record<string, unknown> = {};
  for (const q of questions) {
    const name = `q_${q.key}`;
    if (q.kind === "multi_choice") {
      const vals = form.getAll(name).map(String).filter((v) => q.options?.includes(v));
      if (vals.length) answers[q.key] = vals;
      continue;
    }
    const raw = String(form.get(name) ?? "").trim();
    if (!raw) continue;
    if (q.kind === "number") {
      const n = Number(raw.replace(",", "."));
      answers[q.key] = Number.isFinite(n) ? n : raw;
    } else if (q.kind === "yes_no") {
      answers[q.key] = raw === "yes";
    } else {
      answers[q.key] = raw.slice(0, 4000);
    }
  }
  return answers;
}

export async function submitLeadAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  // Honeypot: Bots füllen das versteckte Feld aus – stillschweigend „erfolgreich“ antworten
  if (String(form.get("website") ?? "") !== "") return { ok: true, data: { waitlist: "0", token: "", success: "" } };
  if (!rateLimit(`lead-submit:${ip}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  const parsed = z.object({
    org: z.string().regex(slugRe), form: z.string().regex(slugRe),
    firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().max(80), email: z.string().trim().email().max(200),
    phone: z.string().trim().max(40), consent: z.literal(true), adult: z.literal(true),
    source: z.union([z.literal(""), sourceSchema]), referral: z.string().trim().max(24),
  }).safeParse({
    org: form.get("org"), form: form.get("form"), firstName: form.get("firstName"), lastName: form.get("lastName") ?? "", email: form.get("email"),
    phone: form.get("phone") ?? "", consent: form.get("consent") === "on", adult: form.get("adult") === "on",
    source: String(form.get("source") ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40), referral: form.get("referral") ?? "",
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0]);
      fields[k] = k === "email" ? "errors.invalidEmail" : k === "consent" ? "leads.public.errors.consent" : k === "adult" ? "leads.public.errors.adult" : "errors.validation";
    }
    return { error: "errors.validation", fieldErrors: fields };
  }
  const p = parsed.data;
  const def = await loadPublicForm(p.org, p.form);
  if (!def) return { error: "errors.notFound" };
  const answers = readAnswers(def.questions, form);
  const missing = def.questions.filter((q) => q.required && answers[q.key] === undefined);
  if (missing.length) return { error: "errors.validation", fieldErrors: Object.fromEntries(missing.map((q) => [`q_${q.key}`, "leads.public.errors.required"])) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_lead", {
    p_org_slug: p.org, p_form_slug: p.form, p_first_name: p.firstName, p_last_name: p.lastName, p_email: p.email, p_phone: p.phone,
    p_answers: answers as never, p_privacy_consent: true, p_adult: true, p_source: p.source || undefined, p_referral: p.referral || undefined,
  });
  if (error) return { error: mapSubmitError(error.message) };
  const r = data as { waitlist: boolean; booking_token: string | null; success_text: string | null };
  return { ok: true, data: { waitlist: r.waitlist ? "1" : "0", token: r.booking_token ?? "", success: r.success_text ?? "" } };
}

const tokenSchema = z.string().regex(/^[0-9a-f]{48}$/);

export async function leadSlotsAction(token: string, from: string, to: string): Promise<{ ok: true; slots: string[] } | { ok: false; error: string }> {
  const parsed = z.object({ token: tokenSchema, from: z.string().regex(dateRe), to: z.string().regex(dateRe) }).safeParse({ token, from, to });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`lead-slots:${await clientIp()}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_available_slots", { p_token: parsed.data.token, p_from: parsed.data.from, p_to: parsed.data.to });
  if (error) return { ok: false, error: error.message.includes("token_invalid") ? "leads.public.errors.token" : "errors.generic" };
  return { ok: true, slots: (data ?? []).map((s: { starts_at: string }) => s.starts_at) };
}

export async function leadBookAction(token: string, start: string): Promise<Result> {
  const parsed = z.object({ token: tokenSchema, start: z.string().datetime({ offset: true }) }).safeParse({ token, start });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`lead-book:${await clientIp()}`, 10, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("lead_book_call", { p_token: parsed.data.token, p_start: parsed.data.start });
  if (error) {
    if (error.message.includes("slot_unavailable")) return { ok: false, error: "calendar.errors.overlap" };
    if (error.message.includes("token_invalid")) return { ok: false, error: "leads.public.errors.token" };
    return { ok: false, error: "errors.generic" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Pipeline (Team)
// ---------------------------------------------------------------------------

const leadFields = (form: FormData) => ({
  firstName: form.get("firstName"), lastName: form.get("lastName") ?? "", email: form.get("email") ?? "", phone: form.get("phone") ?? "",
  source: form.get("source") || "manual", followUp: form.get("followUp") ?? "", assignee: form.get("assignee") ?? "",
});
const leadSchema = z.object({
  firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().max(80),
  email: z.union([z.literal(""), z.string().trim().email().max(200)]), phone: z.string().trim().max(40),
  source: sourceSchema, followUp: z.union([z.literal(""), z.string().regex(dateRe)]), assignee: z.union([z.literal(""), uuid]),
});

export async function createLeadAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("leads.manage");
  const parsed = leadSchema.extend({ note: z.string().trim().max(4000) }).safeParse({ ...leadFields(form), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), "errors.validation"])) };
  const p = parsed.data;
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("leads").insert({
    id, organization_id: membership.organizationId, first_name: p.firstName, last_name: p.lastName, email: p.email || null, phone: p.phone || null,
    source: p.source, follow_up_at: p.followUp || null, assigned_user_id: p.assignee || user.id, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  if (p.note) await supabase.from("lead_activities").insert({ organization_id: membership.organizationId, lead_id: id, kind: "note", body: p.note, created_by: user.id });
  revalidateLeads();
  redirect(`/app/interessenten/${id}`);
}

export async function saveLeadAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("leads.manage");
  const id = uuid.safeParse(form.get("id"));
  const parsed = leadSchema.safeParse(leadFields(form));
  if (!id.success || !parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({
    first_name: p.firstName, last_name: p.lastName, email: p.email || null, phone: p.phone || null, source: p.source,
    follow_up_at: p.followUp || null, assigned_user_id: p.assignee || null,
  }).eq("id", id.data);
  if (error) return { error: error.message.includes("assignee_invalid") ? "leads.errors.assignee" : "errors.forbidden" };
  revalidateLeads(id.data);
  return { ok: true, message: "common.savedSuccess" };
}

export async function setLeadStatusAction(id: string, status: string): Promise<Result> {
  await requirePermission("leads.manage");
  const parsed = z.object({ id: uuid, status: z.enum(LEAD_STATUSES as [string, ...string[]]) }).safeParse({ id, status });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ status: parsed.data.status as never }).eq("id", parsed.data.id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidateLeads(parsed.data.id);
  return { ok: true };
}

export async function addLeadActivityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("leads.manage");
  const parsed = z.object({ leadId: uuid, kind: z.enum(["note", "email", "call", "meeting"]), body: z.string().trim().min(1).max(4000) })
    .safeParse({ leadId: form.get("leadId"), kind: form.get("kind"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("lead_activities").insert({
    organization_id: membership.organizationId, lead_id: parsed.data.leadId, kind: parsed.data.kind, body: parsed.data.body, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidateLeads(parsed.data.leadId);
  return { ok: true };
}

/** Versand über das eigene Mailprogramm protokollieren (die App verschickt selbst keine E-Mails). */
export async function logLeadEmailAction(leadId: string, subject: string): Promise<Result> {
  const { user, membership } = await requirePermission("leads.manage");
  const parsed = z.object({ leadId: uuid, subject: z.string().trim().min(1).max(200) }).safeParse({ leadId, subject });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("lead_activities").insert({
    organization_id: membership.organizationId, lead_id: parsed.data.leadId, kind: "email", body: parsed.data.subject, created_by: user.id,
  });
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidateLeads(parsed.data.leadId);
  return { ok: true };
}

export async function deleteLeadActivityAction(id: string, leadId: string): Promise<Result> {
  await requirePermission("leads.manage");
  if (!uuid.safeParse(id).success || !uuid.safeParse(leadId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("lead_activities").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "errors.forbidden" };
  revalidateLeads(leadId);
  return { ok: true };
}

export async function convertLeadAction(id: string): Promise<Result> {
  await requirePermission("leads.manage");
  await requirePermission("clients.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_lead", { p_lead: id });
  if (error) return { ok: false, error: planLimitError(error.message) ?? "errors.forbidden" };
  revalidateLeads(id);
  revalidatePath("/app/kunden");
  redirect(`/app/kunden/${data as string}`);
}

export async function deleteLeadAction(id: string): Promise<Result> {
  await requirePermission("leads.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("leads").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "errors.forbidden" };
  revalidateLeads();
  redirect("/app/interessenten");
}

// ---------------------------------------------------------------------------
// Formulare, Empfehlungscodes, E-Mail-Vorlagen
// ---------------------------------------------------------------------------

const questionSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,32}$/),
  label: z.string().trim().min(1).max(300),
  kind: z.enum(QUESTION_KINDS),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
}).refine((q) => !["single_choice", "multi_choice"].includes(q.kind) || (q.options?.length ?? 0) >= 2, { message: "options" });

export async function saveLeadFormAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("leads.manage");
  let questions: unknown;
  try { questions = JSON.parse(String(form.get("questions") ?? "[]")); } catch { return { error: "errors.validation" }; }
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]),
    slug: z.string().trim().toLowerCase().regex(slugRe),
    title: z.string().trim().min(1).max(120),
    intro: z.string().trim().max(4000),
    successText: z.string().trim().max(2000),
    waitlistOnly: z.boolean(),
    isActive: z.boolean(),
    booking: z.union([z.literal(""), z.string().regex(/^[0-9a-f-]{36}\|[0-9a-f-]{36}$/)]),
    questions: z.array(questionSchema).max(30),
  }).safeParse({
    id: form.get("id") ?? "", slug: form.get("slug"), title: form.get("title"), intro: form.get("intro") ?? "", successText: form.get("successText") ?? "",
    waitlistOnly: form.get("waitlistOnly") === "on", isActive: form.get("isActive") === "on", booking: form.get("booking") ?? "", questions,
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] = i.path[0] === "slug" ? "errors.slugInvalid" : i.path[0] === "questions" ? "leads.forms.errors.questions" : "errors.validation";
    return { error: "errors.validation", fieldErrors: fields };
  }
  const p = parsed.data;
  if (new Set(p.questions.map((q) => q.key)).size !== p.questions.length) return { error: "leads.forms.errors.questions" };
  const [bookingType, bookingHost] = p.booking ? p.booking.split("|") : [null, null];
  const row = {
    slug: p.slug, title: p.title, intro: p.intro || null, success_text: p.successText || null, waitlist_only: p.waitlistOnly, is_active: p.isActive,
    booking_type_id: bookingType, booking_host_id: bookingHost,
    questions: p.questions.map((q) => ({ ...q, options: ["single_choice", "multi_choice"].includes(q.kind) ? q.options : undefined })) as never,
  };
  const supabase = await createClient();
  const id = p.id || randomUUID();
  const { error } = p.id
    ? await supabase.from("lead_forms").update(row).eq("id", p.id)
    : await supabase.from("lead_forms").insert({ ...row, id, organization_id: membership.organizationId });
  if (error) return { error: error.code === "23505" ? "errors.slugTaken" : error.message.includes("host_invalid") ? "calendar.errors.host" : "errors.forbidden" };
  revalidatePath("/app/interessenten/formulare");
  if (!p.id) redirect(`/app/interessenten/formulare/${id}`);
  revalidatePath(`/app/interessenten/formulare/${id}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function deleteLeadFormAction(id: string): Promise<Result> {
  await requirePermission("leads.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("lead_forms").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/interessenten/formulare");
  redirect("/app/interessenten/formulare");
}

export async function saveReferralCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("leads.manage");
  const parsed = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,24}$/),
    label: z.string().trim().max(80),
    clientId: z.union([z.literal(""), uuid]),
  }).safeParse({ code: form.get("code"), label: form.get("label") ?? "", clientId: form.get("clientId") ?? "" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { code: "leads.referrals.codeInvalid" } };
  const supabase = await createClient();
  const { error } = await supabase.from("referral_codes").insert({
    organization_id: membership.organizationId, code: parsed.data.code, label: parsed.data.label || null, client_id: parsed.data.clientId || null,
  });
  if (error) return { error: error.code === "23505" ? "leads.referrals.codeTaken" : "errors.forbidden" };
  revalidatePath("/app/interessenten/empfehlungen");
  return { ok: true, message: "common.savedSuccess" };
}

export async function toggleReferralCodeAction(id: string, active: boolean): Promise<Result> {
  await requirePermission("leads.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("referral_codes").update({ is_active: active }).eq("id", id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/interessenten/empfehlungen");
  return { ok: true };
}

export async function saveEmailTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("leads.manage");
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]), name: z.string().trim().min(1).max(80), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(8000),
  }).safeParse({ id: form.get("id") ?? "", name: form.get("name"), subject: form.get("subject"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = p.id
    ? await supabase.from("email_templates").update({ name: p.name, subject: p.subject, body: p.body }).eq("id", p.id)
    : await supabase.from("email_templates").insert({ organization_id: membership.organizationId, purpose: "lead", name: p.name, subject: p.subject, body: p.body });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/interessenten/vorlagen");
  return { ok: true, message: "common.savedSuccess" };
}

export async function deleteEmailTemplateAction(id: string): Promise<Result> {
  await requirePermission("leads.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("email_templates").delete().eq("id", id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/interessenten/vorlagen");
  return { ok: true };
}
