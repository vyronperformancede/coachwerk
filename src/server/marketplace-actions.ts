"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { zonedToUtc } from "@/lib/calendar";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/action-state";

const KNOWN = ["consent_required", "invalid_message", "request_active", "rate_limited", "not_found", "invalid_state", "invalid_time",
  "invalid_duration", "invalid_url", "slot_taken", "slot_expired", "too_early"] as const;

function requestError(message: string) {
  const hit = KNOWN.find((k) => message.includes(k));
  return hit ? `marketplace.request.errors.${hit}` : "errors.generic";
}

function refresh() {
  revalidatePath("/kunde/coach-finden", "layout");
  revalidatePath("/app/anfragen");
}

async function requirePersonal() {
  const ctx = await requireClient();
  if (ctx.membership.kind !== "personal") return null;
  return ctx;
}

/** Nutzer: Coach anfragen (Name, E-Mail und Nachricht gehen mit Einwilligung an den Coach). */
export async function requestCoachAction(_prev: ActionState, form: FormData): Promise<ActionState> {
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
