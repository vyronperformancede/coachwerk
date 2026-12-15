"use server";

import { demoBlocked } from "@/server/demo";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requirePermission, requireStaff } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { loadAnswers, loadCheckin, loadPreviousCheckin } from "@/server/checkins";
import { loadClientReport } from "@/server/reporting";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { isProhibitedRequest, pseudonymize, restore } from "@/lib/ai/guard";
import { buildCheckinContext, mapOutput, systemPrompt, type CheckinAiOutput } from "@/lib/ai/checkin-prompt";
import { aiStatus, generateCheckinDraft } from "@/server/ai";
import type { ActionState } from "@/lib/action-state";

export type CheckinAssistResult = { ok: true; draft: CheckinAiOutput } | { ok: false; error: string };

function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Entwurf zu einem eingereichten Check-in (Zusammenfassung, Auffälligkeiten, Antwortentwurf, Planvorschläge).
 * Es wird nichts gespeichert oder versendet; der Coach übernimmt Texte selbst.
 */
export async function generateCheckinAssistAction(checkinId: string): Promise<CheckinAssistResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership, user } = await requirePermission("checkins.manage");
  if (!z.string().uuid().safeParse(checkinId).success) return { ok: false, error: "errors.validation" };
  const orgId = membership.organizationId;

  // 1. Anbieter, Tarif + globaler Schalter, Aktivierung der Organisation
  if (!aiStatus().available) return { ok: false, error: "ai.errors.notConfigured" };
  const ent = await loadEntitlements(orgId);
  if (!ent?.features.includes("ai_assistant")) return { ok: false, error: "ai.errors.notIncluded" };
  const supabase = await createClient();
  const { data: settings } = await supabase.from("organization_ai_settings").select("enabled").eq("organization_id", orgId).maybeSingle();
  if (!settings?.enabled) return { ok: false, error: "ai.errors.orgDisabled" };

  // 2. Check-in (RLS) und Einwilligung des Kunden
  const checkin = await loadCheckin(supabase, checkinId);
  if (!checkin || checkin.organization_id !== orgId) return { ok: false, error: "errors.forbidden" };
  if (checkin.status === "open") return { ok: false, error: "ai.errors.notSubmitted" };
  const { data: consent, error: consentError } = await supabase.rpc("client_ai_consent", { p_client: checkin.client_id });
  if (consentError) return { ok: false, error: "errors.forbidden" };
  if (!consent) return { ok: false, error: "ai.errors.noConsent" };

  if (!rateLimit(`ai:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };

  // 3. Daten sammeln (nur mit den Rechten der angemeldeten Person)
  const [{ answers }, previous, { data: client }] = await Promise.all([
    loadAnswers(supabase, checkinId),
    loadPreviousCheckin(supabase, checkin.client_id, checkin.due_date, checkinId),
    supabase.from("clients").select("first_name, last_name, email, phone, goals").eq("id", checkin.client_id).maybeSingle(),
  ]);
  const to = checkin.due_date;
  const fromCandidate = previous ? shift(previous.due_date, 1) : shift(to, -13);
  const from = fromCandidate < shift(to, -27) ? shift(to, -27) : fromCandidate > to ? shift(to, -6) : fromCandidate;
  const report = await loadClientReport(checkin.client_id, from, to);
  const { locale } = await getT();

  const context = buildCheckinContext({
    locale, addressName: client?.first_name ?? null, title: checkin.title, dueDate: checkin.due_date, clientNote: checkin.client_note, callRequested: checkin.call_requested,
    goals: client?.goals ?? null, questions: checkin.questions, answers,
    previous: previous ? { dueDate: previous.due_date, answers: previous.answers } : null,
    period: { from, to },
    report: report ? {
      training: { ...report.training, records: report.training.records.map((r) => ({ name: r.name, kind: r.kind, value: r.value })) },
      weight: report.weight, habits: report.habits, nutrition: report.nutrition, activities: report.activities,
    } : null,
  });

  // 4. Schutzregeln: medizinische/Substanz-Themen werden nicht übertragen
  if (isProhibitedRequest(context)) return { ok: false, error: "ai.errors.prohibited" };
  const names = [client?.first_name, client?.last_name, client ? `${client.first_name} ${client.last_name}` : null].filter((n): n is string => !!n);
  let pseudo = pseudonymize(context, names);
  for (const extra of [client?.email, client?.phone]) if (extra) pseudo = { text: pseudo.text.split(extra).join("[KONTAKT]"), map: pseudo.map };

  // 5. Kontingent (zählt nur Funktion + Zeitpunkt, keine Inhalte)
  const { data: allowed, error: quotaError } = await createServiceClient().rpc("ai_consume_quota", { p_org: orgId, p_feature: "summarize_checkins" });
  if (quotaError) return { ok: false, error: "errors.generic" };
  if (!allowed) return { ok: false, error: "ai.errors.quota" };

  const res = await generateCheckinDraft(systemPrompt(locale), pseudo.text);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "ai.errors.refused" : "ai.errors.provider" };
  return { ok: true, draft: mapOutput(res.data, (s) => restore(s, pseudo.map, client?.first_name)) };
}

/** Aktivierung/Deaktivierung durch die Organisation (Inhaber/Admin) mit Bestätigung der Hinweise. */
export async function setOrgAiAssistantAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  if (!permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const parsed = z.object({ enabled: z.enum(["0", "1"]), accept: z.literal("on").optional() }).safeParse({
    enabled: form.get("enabled"), accept: form.get("accept") ?? undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  const enabled = parsed.data.enabled === "1";
  if (enabled && parsed.data.accept !== "on") return { error: "ai.settings.acceptRequired" };
  const ent = await loadEntitlements(membership.organizationId);
  if (enabled && !ent?.features.includes("ai_assistant")) return { error: "ai.errors.notIncluded" };
  const supabase = await createClient();
  const { error } = await supabase.from("organization_ai_settings").upsert({
    organization_id: membership.organizationId, enabled, changed_by: user.id, changed_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  return { ok: true };
}

/** Einwilligung des Kunden (freiwillig, jederzeit in den Einstellungen widerrufbar). */
export async function grantAiConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "errors.forbidden" };
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_processing")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/einstellungen");
  return { ok: true };
}
