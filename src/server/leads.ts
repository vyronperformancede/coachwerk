import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type LeadStatus = Database["public"]["Enums"]["lead_status"];
export const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "call_scheduled", "offer_sent", "won", "rejected", "waitlist"];
export const QUESTION_KINDS = ["short_text", "long_text", "number", "yes_no", "single_choice", "multi_choice"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export interface LeadQuestion { key: string; label: string; kind: QuestionKind; required: boolean; options?: string[] }

export interface PublicLeadForm {
  organization: string; title: string; intro: string | null; questions: LeadQuestion[]; waitlist: boolean; booking: boolean;
  accent: string | null; timezone: string;
}

const LIST_FIELDS = "id, first_name, last_name, email, phone, status, source, follow_up_at, created_at, status_changed_at, assigned_user_id, converted_client_id, q_start:answers->>quiz_start, q_days:answers->>quiz_days, q_obstacle:answers->>quiz_obstacle, q_message:answers->>message";

export async function loadLeads(opts: { status?: LeadStatus; q?: string; followUpDue?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase.from("leads").select(LIST_FIELDS).order("created_at", { ascending: false }).limit(500);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.followUpDue) q = q.not("follow_up_at", "is", null).lte("follow_up_at", new Date().toISOString().slice(0, 10)).not("status", "in", "(won,rejected)");
  if (opts.q) {
    // Nur Buchstaben, Ziffern, @ . - Leerzeichen im Suchbegriff (PostgREST-Filter-Syntax schützen)
    const term = opts.q.replace(/[^\p{L}\p{N}@.\- ]/gu, "").trim().slice(0, 60);
    if (term) q = q.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`);
  }
  const { data } = await q;
  return data ?? [];
}
export type LeadListItem = Awaited<ReturnType<typeof loadLeads>>[number];

export async function loadLead(id: string) {
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads")
    .select(`${LIST_FIELDS}, package_id, answers, privacy_consent_at, form_id, referral_code_id, updated_at, lead_forms(title, questions), referral_codes(code, label)`)
    .eq("id", id).maybeSingle();
  if (!lead) return null;
  const [acts, appts] = await Promise.all([
    supabase.from("lead_activities").select("id, kind, body, created_by, created_at").eq("lead_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("appointments").select("id, title, starts_at, status").eq("lead_id", id).order("starts_at", { ascending: false }).limit(20),
  ]);
  return { ...lead, activities: acts.data ?? [], appointments: appts.data ?? [] };
}

export async function loadLeadForms() {
  const supabase = await createClient();
  const { data } = await supabase.from("lead_forms").select("id, slug, title, is_active, waitlist_only, booking_type_id, created_at").order("created_at");
  return data ?? [];
}

export async function loadLeadForm(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("lead_forms").select("*").eq("id", id).maybeSingle();
  return data ? { ...data, questions: (data.questions ?? []) as unknown as LeadQuestion[] } : null;
}

export async function loadReferralCodes() {
  const supabase = await createClient();
  const { data } = await supabase.from("referral_codes").select("id, code, label, is_active, client_id, created_at, clients(first_name, last_name)").order("created_at", { ascending: false }).limit(500);
  return data ?? [];
}

export async function loadEmailTemplates() {
  const supabase = await createClient();
  const { data } = await supabase.from("email_templates").select("id, purpose, name, subject, body").order("name").limit(200);
  return data ?? [];
}

export interface LeadStats {
  total: number; won: number; rejected: number; byStatus: Partial<Record<LeadStatus, number>>;
  bySource: { source: string; total: number; won: number }[]; avgDaysToWin: number | null;
}

export async function loadLeadStats(orgId: string, since: string): Promise<LeadStats | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_stats", { p_org: orgId, p_since: since });
  return error ? null : (data as unknown as LeadStats);
}

export async function loadOrgSlug(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("slug").eq("id", orgId).maybeSingle();
  return data?.slug ?? null;
}

export async function loadPublicForm(orgSlug: string, formSlug: string): Promise<PublicLeadForm | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_lead_form", { p_org_slug: orgSlug, p_form_slug: formSlug });
  return (data as unknown as PublicLeadForm | null) ?? null;
}

export async function loadPublicForms(orgSlug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_lead_forms", { p_org_slug: orgSlug });
  return (data ?? []) as { slug: string; title: string }[];
}

/** Eigener Empfehlungscode eines Kunden (falls vom Coach angelegt). */
export async function loadMyReferral(clientId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("referral_codes").select("code").eq("client_id", clientId).eq("is_active", true).limit(1).maybeSingle();
  return data?.code ?? null;
}

/** Platzhalter in E-Mail-Vorlagen ersetzen ({vorname}, {nachname}, {coach}, {paket}). */
export function fillTemplate(text: string, vars: { firstName: string; lastName: string; coach: string; packageName?: string }) {
  return text.replaceAll("{vorname}", vars.firstName).replaceAll("{nachname}", vars.lastName).replaceAll("{coach}", vars.coach).replaceAll("{paket}", vars.packageName ?? "")
    .replaceAll("{firstName}", vars.firstName).replaceAll("{lastName}", vars.lastName);
}
