"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { rateLimit } from "@/lib/rate-limit";
import { SUPPLEMENT_TIMINGS, WEEKLY_RATES } from "@/lib/nutrition/day-goals";
import { BANK_MIN_RANGE, BANK_MIN_UNITS } from "@/lib/nutrition/smart";
import type { ActionState } from "@/lib/action-state";

/**
 * Trainings-/Ruhetag-Ziele, adaptives Kalorienziel, Fastentimer und Supplement-Plan.
 * Autorisierung zusätzlich per RLS und security-definer-RPCs (supabase/migrations/20261213004000_nutrition_goals_fasting_supplements.sql).
 */
type Result = { ok: true; message?: string } | { ok: false; error: string };
const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const goalNum = (max: number) => z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().int().min(0).max(max).nullable());
const kcalNum = goalNum(10000).refine((v) => v === null || v >= 500, { message: "min" });
const weekdays = z.array(z.coerce.number().int().min(0).max(6)).max(7).transform((a) => [...new Set(a)].sort());

const goalsSchema = z.object({
  kcal_goal: kcalNum, protein_goal_g: goalNum(1000), carbs_goal_g: goalNum(2000), fat_goal_g: goalNum(1000),
  rest_kcal_goal: kcalNum, rest_protein_goal_g: goalNum(1000), rest_carbs_goal_g: goalNum(2000), rest_fat_goal_g: goalNum(1000),
  training_weekdays: weekdays,
});
const adaptiveSchema = z.object({
  adaptive_enabled: z.boolean(),
  weekly_rate_kg: z.coerce.number().refine((v) => (WEEKLY_RATES as readonly number[]).includes(v)),
});
const GOAL_KEYS = ["kcal_goal", "protein_goal_g", "carbs_goal_g", "fat_goal_g", "rest_kcal_goal", "rest_protein_goal_g", "rest_carbs_goal_g", "rest_fat_goal_g"] as const;

function readGoals(form: FormData) {
  const raw: Record<string, string> = Object.fromEntries(GOAL_KEYS.map((k) => [k, (form.get(k) as string | null) ?? ""]));
  const days = form.getAll("training_weekdays").map(String);
  raw.training_weekdays = days.join(",");
  const goals = goalsSchema.safeParse({ ...raw, training_weekdays: days });
  const adaptive = adaptiveSchema.safeParse({ adaptive_enabled: form.get("adaptive_enabled") === "on", weekly_rate_kg: form.get("weekly_rate_kg") ?? "0" });
  return { raw, goals, adaptive };
}

/** Persönlicher Bereich ohne Ernährungsfunktion im Tarif darf nichts speichern (wie das Tagebuch selbst). */
async function clientContext() {
  const ctx = await requireClient();
  if (ctx.membership.kind === "personal" && !(await loadOrgFeatures(ctx.membership.organizationId)).has("nutrition")) return null;
  return ctx;
}

function refreshClient() {
  revalidatePath("/kunde/ernaehrung", "layout");
}
function refreshStaff(clientId: string) {
  revalidatePath(`/app/kunden/${clientId}`);
  revalidatePath(`/app/kunden/${clientId}/ernaehrungsziele`);
}

const rpcError = (message: string | undefined): string => {
  if (message?.includes("already_decided")) return "nutriGoals.adaptive.errors.already_decided";
  if (message?.includes("invalid_kcal")) return "nutriGoals.adaptive.errors.invalid_kcal";
  if (message?.includes("forbidden")) return "errors.forbidden";
  return "errors.generic";
};

// ---------------------------------------------------------------------------
// Ziele
// ---------------------------------------------------------------------------

/** Eigene Ziele (Kunde/Selbst-Tracker). Adaptive Einstellungen nur im persönlichen Bereich – bei Coach-Kunden steuert das der Coach. */
export async function saveOwnGoalsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await clientContext();
  if (!ctx) return { error: "errors.forbidden" };
  const { raw, goals, adaptive } = readGoals(form);
  if (!goals.success || !adaptive.success) return { error: "errors.validation", data: raw };
  const supabase = await createClient();
  const { error } = await supabase.from("client_nutrition_settings").upsert({
    client_id: ctx.clientId, organization_id: ctx.membership.organizationId, ...goals.data,
    ...(ctx.membership.kind === "personal" ? adaptive.data : {}),
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.generic", data: raw };
  refreshClient();
  return { ok: true, message: "common.savedSuccess" };
}

/** Ziele eines Kunden durch das Team (inkl. adaptiver Einstellungen). */
export async function saveClientGoalsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("nutrition.manage");
  const clientId = uuid.safeParse(form.get("clientId"));
  const { raw, goals, adaptive } = readGoals(form);
  if (!clientId.success || !goals.success || !adaptive.success) return { error: "errors.validation", data: raw };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_client_nutrition_goals", { p_client: clientId.data, p_goals: { ...goals.data, ...adaptive.data } });
  if (error) return { error: rpcError(error.message), data: raw };
  refreshStaff(clientId.data);
  return { ok: true, message: "nutriGoals.coach.saved" };
}

/** Wochenkonto-Untergrenze eines Kunden festlegen (lock) oder für den Kunden freigeben. */
const bankMinSchema = z.object({
  clientId: uuid, unit: z.enum(BANK_MIN_UNITS), value: z.number().int().nullable(), lock: z.boolean(),
}).refine((m) => m.value == null || (m.value >= BANK_MIN_RANGE[m.unit][0] && m.value <= BANK_MIN_RANGE[m.unit][1]));

export async function setClientBankMinAction(payload: unknown): Promise<{ ok: boolean; error?: string }> {
  await requirePermission("nutrition.manage");
  const p = bankMinSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_client_bank_min", { p_client: p.data.clientId, p_unit: p.data.unit, p_value: p.data.value as number, p_lock: p.data.lock });
  if (error) return { ok: false, error: rpcError(error.message) };
  refreshStaff(p.data.clientId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Adaptives Kalorienziel
// ---------------------------------------------------------------------------
const decideSchema = z.object({
  id: uuid, accept: z.boolean(),
  kcal: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1200).max(6000).nullable()),
});

async function decide(input: { id: string; accept: boolean; kcal?: string | number | null }): Promise<Result> {
  const p = decideSchema.safeParse({ ...input, kcal: input.kcal ?? null });
  if (!p.success) return { ok: false, error: input.kcal ? "nutriGoals.adaptive.errors.invalid_kcal" : "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_nutrition_target_suggestion", { p_id: p.data.id, p_accept: p.data.accept, p_kcal: p.data.kcal ?? undefined });
  if (error) return { ok: false, error: rpcError(error.message) };
  return { ok: true, message: p.data.accept ? "nutriGoals.adaptive.accepted" : "nutriGoals.adaptive.dismissed" };
}

export async function decideOwnTargetAction(input: { id: string; accept: boolean; kcal?: string | number | null }): Promise<Result> {
  if (!(await clientContext())) return { ok: false, error: "errors.forbidden" };
  const r = await decide(input);
  if (r.ok) refreshClient();
  return r;
}

export async function decideClientTargetAction(clientId: string, input: { id: string; accept: boolean; kcal?: string | number | null }): Promise<Result> {
  await requirePermission("nutrition.manage");
  if (!uuid.safeParse(clientId).success) return { ok: false, error: "errors.validation" };
  const r = await decide(input);
  if (r.ok) refreshStaff(clientId);
  return r;
}

export async function refreshOwnTargetAction(): Promise<Result> {
  const ctx = await clientContext();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`ntarget:${ctx.user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("refresh_nutrition_target_suggestion", { p_client: ctx.clientId });
  if (error) return { ok: false, error: rpcError(error.message) };
  refreshClient();
  return { ok: true, message: "nutriGoals.adaptive.refreshed" };
}

export async function refreshClientTargetAction(clientId: string): Promise<Result> {
  const { user } = await requirePermission("nutrition.manage");
  if (!uuid.safeParse(clientId).success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`ntarget:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("refresh_nutrition_target_suggestion", { p_client: clientId });
  if (error) return { ok: false, error: rpcError(error.message) };
  refreshStaff(clientId);
  return { ok: true, message: "nutriGoals.adaptive.refreshed" };
}

// ---------------------------------------------------------------------------
// Fasten
// ---------------------------------------------------------------------------
const hours = z.coerce.number().min(8).max(72).transform((v) => Math.round(v * 2) / 2);
const startAt = z.string().datetime({ offset: true }).optional();

export async function startFastAction(input: { targetHours: number; startedAt?: string }): Promise<Result> {
  const ctx = await clientContext();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const p = z.object({ targetHours: hours, startedAt: startAt }).safeParse(input);
  if (!p.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`fast:${ctx.user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const started = p.data.startedAt ? new Date(p.data.startedAt) : new Date();
  if (started.getTime() > Date.now() + 60_000 || Date.now() - started.getTime() > 3 * 86_400_000) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("fasting_sessions").insert({
    id: randomUUID(), organization_id: ctx.membership.organizationId, client_id: ctx.clientId,
    started_at: started.toISOString(), target_hours: p.data.targetHours,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "nutriGoals.fasting.alreadyRunning" : "errors.generic" };
  refreshClient();
  return { ok: true, message: "nutriGoals.fasting.started" };
}

export async function endFastAction(id: string): Promise<Result> {
  const ctx = await clientContext();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: row } = await supabase.from("fasting_sessions").select("started_at").eq("id", id).eq("client_id", ctx.clientId).is("ended_at", null).maybeSingle();
  if (!row) return { ok: false, error: "errors.notFound" };
  // Ein Fasten, das versehentlich sehr lange lief, wird auf 7 Tage begrenzt (Datenbankregel)
  const end = new Date(Math.min(Date.now(), new Date(row.started_at).getTime() + 7 * 86_400_000));
  if (end.getTime() <= new Date(row.started_at).getTime()) {
    await supabase.from("fasting_sessions").delete().eq("id", id).eq("client_id", ctx.clientId);
  } else {
    const { error } = await supabase.from("fasting_sessions").update({ ended_at: end.toISOString() }).eq("id", id).eq("client_id", ctx.clientId);
    if (error) return { ok: false, error: "errors.generic" };
  }
  refreshClient();
  return { ok: true, message: "nutriGoals.fasting.ended" };
}

export async function updateFastStartAction(input: { id: string; startedAt: string; targetHours?: number }): Promise<Result> {
  const ctx = await clientContext();
  const p = z.object({ id: uuid, startedAt: z.string().datetime({ offset: true }), targetHours: hours.optional() }).safeParse(input);
  if (!ctx || !p.success) return { ok: false, error: "errors.validation" };
  const started = new Date(p.data.startedAt);
  if (started.getTime() > Date.now() + 60_000 || Date.now() - started.getTime() > 3 * 86_400_000) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("fasting_sessions")
    .update({ started_at: started.toISOString(), ...(p.data.targetHours ? { target_hours: p.data.targetHours } : {}) })
    .eq("id", p.data.id).eq("client_id", ctx.clientId).is("ended_at", null);
  if (error) return { ok: false, error: "errors.generic" };
  refreshClient();
  return { ok: true };
}

export async function deleteFastAction(id: string): Promise<Result> {
  const ctx = await clientContext();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("fasting_sessions").delete().eq("id", id).eq("client_id", ctx.clientId);
  if (error) return { ok: false, error: "errors.generic" };
  refreshClient();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Supplements
// ---------------------------------------------------------------------------
const supplementSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1).max(80),
  dose: z.string().trim().max(60),
  timing: z.enum(SUPPLEMENT_TIMINGS),
  weekdays,
  notes: z.string().trim().max(300),
  active: z.boolean(),
});

function readSupplement(form: FormData) {
  const raw = {
    id: String(form.get("id") ?? ""), name: String(form.get("name") ?? ""), dose: String(form.get("dose") ?? ""),
    timing: String(form.get("timing") ?? "morning"), notes: String(form.get("notes") ?? ""),
  };
  return { raw, parsed: supplementSchema.safeParse({ ...raw, weekdays: form.getAll("weekdays").map(String), active: form.get("active") !== "off" && form.get("paused") !== "on" }) };
}

async function saveSupplement(clientId: string, organizationId: string, form: FormData): Promise<ActionState> {
  const { raw, parsed } = readSupplement(form);
  if (!parsed.success) return { error: "errors.validation", data: raw };
  const supabase = await createClient();
  const { id, ...rest } = parsed.data;
  const values = { ...rest, dose: rest.dose || null, notes: rest.notes || null };
  const { error } = id
    ? await supabase.from("supplement_items").update(values).eq("id", id).eq("client_id", clientId)
    : await supabase.from("supplement_items").insert({ id: randomUUID(), organization_id: organizationId, client_id: clientId, ...values });
  if (error) return { error: "errors.forbidden", data: raw };
  return { ok: true, message: "nutriGoals.supplements.saved" };
}

export async function saveOwnSupplementAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await clientContext();
  if (!ctx) return { error: "errors.forbidden" };
  const r = await saveSupplement(ctx.clientId, ctx.membership.organizationId, form);
  if (r.ok) refreshClient();
  return r;
}

export async function saveClientSupplementAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("nutrition.manage");
  const clientId = uuid.safeParse(form.get("clientId"));
  if (!clientId.success) return { error: "errors.validation" };
  const r = await saveSupplement(clientId.data, membership.organizationId, form);
  if (r.ok) refreshStaff(clientId.data);
  return r;
}

export async function deleteOwnSupplementAction(id: string): Promise<Result> {
  const ctx = await clientContext();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("supplement_items").delete({ count: "exact" }).eq("id", id).eq("client_id", ctx.clientId);
  if (error || !count) return { ok: false, error: "errors.forbidden" };
  refreshClient();
  return { ok: true, message: "nutriGoals.supplements.deleted" };
}

export async function deleteClientSupplementAction(clientId: string, id: string): Promise<Result> {
  await requirePermission("nutrition.manage");
  if (!uuid.safeParse(clientId).success || !uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("supplement_items").delete({ count: "exact" }).eq("id", id).eq("client_id", clientId);
  if (error || !count) return { ok: false, error: "errors.forbidden" };
  refreshStaff(clientId);
  return { ok: true, message: "nutriGoals.supplements.deleted" };
}

/** Einnahme abhaken bzw. zurücknehmen. */
export async function toggleSupplementIntakeAction(input: { itemId: string; date: string; taken: boolean }): Promise<Result> {
  const ctx = await clientContext();
  const p = z.object({ itemId: uuid, date: isoDate, taken: z.boolean() }).safeParse(input);
  if (!ctx || !p.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`supp:${ctx.user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { error } = p.data.taken
    ? await supabase.from("supplement_intakes").upsert({ item_id: p.data.itemId, organization_id: ctx.membership.organizationId, client_id: ctx.clientId, intake_date: p.data.date }, { onConflict: "item_id,intake_date", ignoreDuplicates: true })
    : await supabase.from("supplement_intakes").delete().eq("item_id", p.data.itemId).eq("client_id", ctx.clientId).eq("intake_date", p.data.date);
  if (error) return { ok: false, error: "errors.generic" };
  refreshClient();
  return { ok: true };
}
