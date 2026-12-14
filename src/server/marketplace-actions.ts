"use server";

import { demoBlocked } from "@/server/demo";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { zonedToUtc } from "@/lib/calendar";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/action-state";
import { planLimitError } from "@/lib/plan-limits";
import { processCoachingBilling } from "@/server/coaching-billing";

const KNOWN = ["not_eligible", "invalid_rating", "invalid_body", "review_removed", "reason_required", "already_reported", "code_mismatch", "already_imported", "invalid_category", "consent_required", "invalid_message", "request_active", "rate_limited", "not_found", "invalid_state", "invalid_time",
  "invalid_duration", "invalid_url", "slot_taken", "slot_expired", "too_early"] as const;

function requestError(message: string) {
  const limit = planLimitError(message);
  if (limit) return limit;
  const hit = KNOWN.find((k) => message.includes(k));
  return hit ? `marketplace.request.errors.${hit}` : "errors.generic";
}

function refresh() {
  revalidatePath("/kunde", "layout");
  revalidatePath("/app/anfragen");
}

/** Abo-Pause/-Fortsetzung/-Kündigung sofort anstoßen (sonst beim nächsten Systemjob). Fehler blockieren die Aktion nicht. */
async function kickBilling(requestId: string) {
  try { await processCoachingBilling(1, requestId); } catch { /* wird vom Systemjob erneut versucht bzw. als failed markiert */ }
}

async function requirePersonal() {
  const ctx = await requireClient();
  if (ctx.membership.kind !== "personal") return null;
  return ctx;
}

/** Nutzer: Coach anfragen (Name, E-Mail und Nachricht gehen mit Einwilligung an den Coach). */
export async function requestCoachAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const ctx = await requirePersonal();
  if (!ctx) return { error: "errors.forbidden" };
  if (!rateLimit(`coach-request:${ctx.user.id}`, 5, 60_000)) return { error: "errors.rateLimited" };
  const parsed = z.object({ org: z.string().uuid(), message: z.string().trim().min(1).max(1000), consent: z.literal("on") })
    .safeParse({ org: form.get("org"), message: form.get("message") ?? "", consent: form.get("consent") });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "consent") ? "marketplace.request.errors.consent_required" : "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_coach", { p_org: parsed.data.org, p_message: parsed.data.message, p_consent: true });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: "marketplace.request.sent" };
}

const idSchema = z.object({ id: z.string().uuid() });

/** Nutzer: vorgeschlagenen Termin annehmen oder einen anderen Termin wünschen. */
export async function respondSlotAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await requirePersonal())) return { error: "errors.forbidden" };
  const parsed = idSchema.extend({ accept: z.enum(["yes", "no"]) }).safeParse({ id: form.get("id"), accept: form.get("accept") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_request_slot", { p_request: parsed.data.id, p_accept: parsed.data.accept === "yes" });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: parsed.data.accept === "yes" ? "marketplace.request.slotAccepted" : "marketplace.request.slotDeclined" };
}

/** Nutzer oder Coach-Team: der Zusammenarbeit zustimmen. */
export async function agreeRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: form.get("id") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("agree_coach_request", { p_request: parsed.data.id });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: data === "agreed" ? "marketplace.request.agreedBoth" : "marketplace.request.agreedOne" };
}

/** Nutzer (zurückziehen) oder Coach-Team (ablehnen). */
export async function declineRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = idSchema.extend({ reason: z.string().trim().max(500) }).safeParse({ id: form.get("id"), reason: form.get("reason") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_coach_request", { p_request: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: "marketplace.request.closed" };
}

/** Coach-Team: Termin für das Kennenlerngespräch vorschlagen (Zeit in der Zeitzone der Organisation). */
export async function proposeSlotAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireFeature("marketplace");
  const { membership } = await requirePermission("leads.manage");
  const parsed = idSchema.extend({
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), minutes: z.coerce.number().int().min(15).max(90),
    url: z.string().trim().url().max(500), note: z.string().trim().max(500),
  }).safeParse({ id: form.get("id"), start: form.get("start"), minutes: form.get("minutes"), url: form.get("url"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "url") ? "marketplace.request.errors.invalid_url" : "errors.validation" };
  const start = zonedToUtc(parsed.data.start, await loadOrgTz(membership.organizationId));
  if (!start) return { error: "marketplace.request.errors.invalid_time" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_request_slot", {
    p_request: parsed.data.id, p_starts: start.toISOString(), p_minutes: parsed.data.minutes, p_meeting_url: parsed.data.url, p_note: parsed.data.note,
  });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: "marketplace.inbox.proposed" };
}

const CATEGORIES = ["measurements", "workouts", "nutrition", "habits", "activities", "goals"] as const;

/** Coach-Team: Nutzer nach beidseitiger Zustimmung per Kennung übernehmen (legt die Kundenakte an). */
export async function linkRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireFeature("marketplace");
  await requirePermission("clients.manage");
  const parsed = idSchema.extend({ code: z.string().trim().min(6).max(20) }).safeParse({ id: form.get("id"), code: form.get("code") ?? "" });
  if (!parsed.success) return { error: "marketplace.request.errors.code_mismatch" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("link_coach_request", { p_request: parsed.data.id, p_code: parsed.data.code });
  if (error) return { error: requestError(error.message) };
  await kickBilling(parsed.data.id);
  refresh();
  revalidatePath("/app/kunden");
  return { ok: true, message: "marketplace.inbox.linked" };
}

/** Nutzer: ausgewählte Bereiche aus dem persönlichen Bereich in die Kundenakte beim Coach kopieren. */
export async function importDataAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const parsed = idSchema.extend({ categories: z.array(z.enum(CATEGORIES)) }).safeParse({ id: form.get("id"), categories: form.getAll("categories") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("import_personal_data", { p_request: parsed.data.id, p_categories: parsed.data.categories });
  if (error) return { error: requestError(error.message) };
  refresh();
  return { ok: true, message: "marketplace.request.importDone" };
}

/** Nutzer oder Coach-Team: Betreuung beenden (Zugang beim Coach endet, pausiertes Nutzer-Abo wird fortgesetzt). */
export async function endCoachingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = idSchema.extend({ reason: z.string().trim().max(500) }).safeParse({ id: form.get("id"), reason: form.get("reason") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_coaching", { p_request: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { error: requestError(error.message) };
  await kickBilling(parsed.data.id);
  refresh();
  revalidatePath("/app/kunden");
  return { ok: true, message: "marketplace.request.ended" };
}

/** Nutzer: pausiertes Nutzer-Abo kündigen; das Restguthaben wird anteilig erstattet. */
export async function cancelPausedSubscriptionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requireClient();
  if (form.get("confirm") !== "on") return { error: "marketplace.request.errors.confirm" };
  const supabase = await createClient();
  const { data: mine } = await supabase.rpc("my_coach_request");
  const { error } = await supabase.rpc("cancel_paused_consumer_subscription");
  if (error) return { error: requestError(error.message) };
  const id = (mine as { id?: string } | null)?.id;
  if (id) await kickBilling(id);
  refresh();
  return { ok: true, message: "marketplace.request.cancelRequested" };
}

// ---------------------------------------------------------------------
// Bewertungen
// ---------------------------------------------------------------------

/** Nutzer: Betreuung bewerten bzw. eigene Bewertung ändern (geht jeweils in die Prüfung). */
export async function submitReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const ctx = await requireClient();
  if (!rateLimit(`coach-review:${ctx.user.id}`, 10, 60_000)) return { error: "errors.rateLimited" };
  const parsed = idSchema.extend({
    rating: z.coerce.number().int().min(1).max(5), body: z.string().trim().max(1500).refine((v) => !/[<>]/.test(v)), show_name: z.enum(["on"]).optional(),
  }).safeParse({ id: form.get("id"), rating: form.get("rating"), body: form.get("body") ?? "", show_name: form.get("show_name") ?? undefined });
  if (!parsed.success) {
    return { error: parsed.error.issues.some((i) => i.path[0] === "rating") ? "marketplace.request.errors.invalid_rating" : "marketplace.request.errors.invalid_body" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_coach_review", {
    p_request: parsed.data.id, p_rating: parsed.data.rating, p_body: parsed.data.body, p_show_name: parsed.data.show_name === "on",
  });
  if (error) return { error: requestError(error.message) };
  revalidatePath("/kunde/coach-finden", "layout");
  return { ok: true, message: "marketplace.reviews.form.saved" };
}

/** Nutzer: eigene Bewertung löschen. */
export async function deleteReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const parsed = idSchema.safeParse({ id: form.get("id") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_coach_review", { p_review: parsed.data.id });
  if (error) return { error: requestError(error.message) };
  revalidatePath("/kunde/coach-finden", "layout");
  return { ok: true, message: "marketplace.reviews.form.deleted" };
}

/** Coach: öffentlich auf eine Bewertung antworten (leer = Antwort löschen). */
export async function replyReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requirePermission("organization.manage");
  const parsed = idSchema.extend({ reply: z.string().trim().max(1000).refine((v) => !/[<>]/.test(v)) })
    .safeParse({ id: form.get("id"), reply: form.get("reply") ?? "" });
  if (!parsed.success) return { error: "marketplace.request.errors.invalid_body" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reply_coach_review", { p_review: parsed.data.id, p_reply: parsed.data.reply });
  if (error) return { error: requestError(error.message) };
  revalidatePath("/app/steckbrief");
  return { ok: true, message: parsed.data.reply ? "marketplace.reviews.coach.replySaved" : "marketplace.reviews.coach.replyDeleted" };
}

/** Coach: Bewertung zur Prüfung melden (z. B. keine echte Betreuung, Beleidigung). Löschen kann nur der Super-Admin. */
export async function reportReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requirePermission("organization.manage");
  const parsed = idSchema.extend({ reason: z.string().trim().min(10).max(1000) }).safeParse({ id: form.get("id"), reason: form.get("reason") ?? "" });
  if (!parsed.success) return { error: "marketplace.request.errors.reason_required" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_coach_review", { p_review: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { error: requestError(error.message) };
  revalidatePath("/app/steckbrief");
  return { ok: true, message: "marketplace.reviews.coach.reported" };
}
