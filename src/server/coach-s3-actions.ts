"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { isoDateInTz } from "@/server/training";
import type { ActionState } from "@/lib/action-state";

type Result = { ok: true; count?: number } | { ok: false; error: string };
const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/* ---------- Sammel-Planwechsel ---------- */

const bulkSchema = z.object({
  kind: z.enum(["training", "nutrition"]),
  fromKey: uuid,
  toId: uuid,
  clientIds: z.array(uuid).min(1).max(200),
  startDate: iso,
});

/**
 * Mehrere Kunden auf einen anderen Plan umstellen: bisherige Zuweisung (Original oder individuelle Kopie) endet am Vortag
 * des Starts, der neue Plan wird ab dem Starttag zugewiesen. Nur Pläne der eigenen Organisation (RLS), Ziel muss veröffentlicht sein.
 */
export async function bulkPlanChangeAction(payload: unknown): Promise<Result> {
  const p = bulkSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const isT = p.data.kind === "training";
  const { membership, user } = await requirePermission(isT ? "training.manage" : "nutrition.manage");
  if (!rateLimit(`bulkplan:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  if (p.data.fromKey === p.data.toId) return { ok: false, error: "coachS3.bulk.errors.same" };
  const today = isoDateInTz(new Date());
  if (p.data.startDate < today || p.data.startDate > addDays(today, 180)) return { ok: false, error: "coachS3.bulk.errors.date" };
  const supabase = await createClient();
  const planTable = isT ? "workout_programs" : "nutrition_plans";
  const assignTable = isT ? "program_assignments" : "nutrition_assignments";
  const planCol = isT ? "program_id" : "plan_id";
  // Ziel prüfen: eigener, nicht kundenspezifischer, veröffentlichter Plan
  const { data: target } = await supabase.from(planTable).select("id, client_id, archived_at").eq("id", p.data.toId).maybeSingle();
  if (!target || target.client_id || target.archived_at) return { ok: false, error: "errors.validation" };
  const published = isT
    ? await supabase.from("workout_program_versions").select("id", { count: "exact", head: true }).eq("program_id", p.data.toId).neq("status", "draft")
    : await supabase.from("nutrition_plan_versions").select("id", { count: "exact", head: true }).eq("plan_id", p.data.toId).eq("status", "published");
  if (!published.count) return { ok: false, error: isT ? "training.assign.noPublished" : "nutrition.assign.noPublished" };
  // Quellpläne: Original + individuelle Kopien davon
  const { data: family } = await supabase.from(planTable).select("id").or(`id.eq.${p.data.fromKey},derived_from.eq.${p.data.fromKey}`).limit(500);
  const familyIds = (family ?? []).map((f) => f.id);
  if (!familyIds.length) return { ok: false, error: "errors.validation" };
  const { data: current } = await supabase.from(assignTable).select("id, client_id, status, start_date")
    .in(planCol, familyIds).in("client_id", p.data.clientIds).in("status", ["active", "scheduled"]);
  const byClient = new Map<string, { id: string; status: string; start_date: string }[]>();
  for (const a of current ?? []) byClient.set(a.client_id, [...(byClient.get(a.client_id) ?? []), a]);
  const start = p.data.startDate;
  const dayBefore = addDays(start, -1);
  let count = 0;
  for (const clientId of p.data.clientIds) {
    const olds = byClient.get(clientId);
    if (!olds?.length) continue; // nur Kunden, die den Quellplan wirklich haben
    for (const o of olds) {
      const upd = o.start_date >= start
        ? { status: "cancelled" }
        : start <= today ? { status: "completed", end_date: dayBefore } : { end_date: dayBefore };
      const { error } = await supabase.from(assignTable).update(upd).eq("id", o.id);
      if (error) return { ok: false, error: "errors.forbidden" };
    }
    const { error } = await supabase.from(assignTable).insert({
      organization_id: membership.organizationId, [planCol]: p.data.toId, client_id: clientId, start_date: start,
      status: start > today ? "scheduled" : "active", assigned_by: user.id,
    } as never);
    if (error) return { ok: false, error: "errors.forbidden" };
    await supabase.rpc("log_event", {
      p_org: membership.organizationId, p_action: isT ? "program.assigned" : "nutrition.assigned", p_entity_type: "client", p_entity_id: clientId,
      p_metadata: { [planCol]: p.data.toId, bulk: true },
    });
    count++;
  }
  revalidatePath("/app/training/sammelwechsel");
  return { ok: true, count };
}

/* ---------- Bewertungs-Anfrage und Zufriedenheits-Puls (Einstellungen) ---------- */

const MILESTONES = ["goal", "workouts_50", "weeks_12", "weeks_26"] as const;

export async function saveFeedbackSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({
    review_enabled: z.boolean(), pulse_enabled: z.boolean(),
    review_milestones: z.array(z.enum(MILESTONES)).max(4),
    pulse_weeks: z.coerce.number().int().min(4).max(26),
  }).safeParse({
    review_enabled: form.get("review_enabled") === "on", pulse_enabled: form.get("pulse_enabled") === "on",
    review_milestones: form.getAll("review_milestones"), pulse_weeks: form.get("pulse_weeks"),
  });
  if (!parsed.success) return { error: "errors.validation" };
  if (parsed.data.review_enabled && !parsed.data.review_milestones.length) return { error: "coachS3.feedback.errors.noMilestone" };
  const supabase = await createClient();
  const { error } = await supabase.from("coach_feedback_settings").upsert({ organization_id: membership.organizationId, ...parsed.data }, { onConflict: "organization_id" });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/kundenbindung");
  return { ok: true, message: "coachS3.feedback.saved" };
}

/* ---------- Puls beantworten (Kunde) ---------- */

export async function answerPulseAction(payload: unknown): Promise<Result> {
  const { user } = await requireClient();
  if (!rateLimit(`pulse:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.object({ id: uuid, score: z.number().int().min(0).max(10), comment: z.string().trim().max(500) }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_pulse", { p_id: p.data.id, p_score: p.data.score, p_comment: p.data.comment });
  if (error) return { ok: false, error: error.message.includes("closed") ? "coachS3.pulse.closed" : "errors.generic" };
  revalidatePath("/kunde");
  return { ok: true };
}

export async function skipPulseAction(id: unknown): Promise<Result> {
  await requireClient();
  const p = uuid.safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("skip_pulse", { p_id: p.data });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde");
  return { ok: true };
}
