"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, requireClient, requireStaff, requireUser } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { ACTIVITY_TYPES } from "@/lib/habits";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optNum = (max: number) => z.union([z.literal(""), z.coerce.number().finite().min(0).max(max)]).transform((v) => (v === "" ? null : v));

function revalidateClient(clientId: string) {
  revalidatePath(`/app/kunden/${clientId}`);
  revalidatePath("/kunde/gewohnheiten");
  revalidatePath("/kunde/aktivitaeten");
  revalidatePath("/kunde");
}

async function staffClient(clientId: string) {
  const { user } = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("id, organization_id").eq("id", clientId).maybeSingle();
  return { user, supabase, client: data };
}

/**
 * Gewohnheiten pflegt der Coach; im persönlichen Bereich eines Selbst-Trackers (ohne Coach) der Nutzer selbst.
 * RLS erzwingt dasselbe (habits_write bzw. habits_self_write).
 */
async function habitOwnerClient(clientId: string) {
  const self = await getActiveMembership("client");
  if (self?.kind === "personal") {
    const { user, clientId: own } = await requireClient();
    if (own !== clientId) return { user, supabase: await createClient(), client: null };
    return { user, supabase: await createClient(), client: { id: own, organization_id: self.organizationId } };
  }
  return staffClient(clientId);
}

// ---------------------------------------------------------------------------
// Coach (bzw. Selbst-Tracker): Gewohnheiten
// ---------------------------------------------------------------------------

export async function saveHabitAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({
    clientId: uuid, title: z.string().trim().min(1).max(120), description: z.string().trim().max(1000),
    kind: z.enum(["check", "count"]), target: optNum(999999), unit: z.string().trim().max(20),
    frequency: z.enum(["daily", "weekly"]), weekdays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
    timesPerWeek: optNum(7), start_date: isoDate, end_date: z.union([z.literal(""), isoDate]), streaks: z.boolean(),
  }).safeParse({
    clientId: form.get("clientId"), title: form.get("title"), description: form.get("description") ?? "",
    kind: form.get("kind"), target: form.get("target") ?? "", unit: form.get("unit") ?? "",
    frequency: form.get("frequency"), weekdays: form.getAll("weekdays"), timesPerWeek: form.get("timesPerWeek") ?? "",
    start_date: form.get("start_date"), end_date: form.get("end_date") ?? "", streaks: form.get("streaks") === "on",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  if (p.kind === "count" && !p.target) return { error: "errors.validation", fieldErrors: { target: "errors.validation" } };
  if (p.frequency === "weekly" && !p.timesPerWeek) return { error: "errors.validation", fieldErrors: { timesPerWeek: "errors.validation" } };
  if (p.end_date && p.end_date < p.start_date) return { error: "errors.validation" };
  const { user, supabase, client } = await habitOwnerClient(p.clientId);
  if (!client) return { error: "errors.forbidden" };
  const { error } = await supabase.from("habits").insert({
    id: randomUUID(), organization_id: client.organization_id, client_id: client.id, title: p.title, description: p.description || null,
    kind: p.kind, target_value: p.kind === "count" ? p.target : null, unit: p.unit || null, frequency: p.frequency,
    weekdays: p.frequency === "daily" ? [...new Set(p.weekdays)].sort() : [], times_per_week: p.frequency === "weekly" ? p.timesPerWeek : null,
    start_date: p.start_date, end_date: p.end_date || null, streaks_enabled: p.streaks, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidateClient(client.id);
  return { ok: true, message: "habits.saved" };
}

export async function setHabitStateAction(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const op = z.enum(["pause", "resume", "archive"]).parse(form.get("op"));
  const { supabase, client } = await habitOwnerClient(clientId);
  if (!client) return;
  const now = new Date().toISOString();
  await supabase.from("habits").update(op === "pause" ? { paused_at: now } : op === "resume" ? { paused_at: null } : { archived_at: now }).eq("id", id).eq("client_id", client.id);
  revalidateClient(clientId);
}

export async function addHabitCommentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireStaff();
  const parsed = z.object({ habitId: uuid, body: z.string().trim().min(1).max(2000) }).safeParse({ habitId: form.get("habitId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: h } = await supabase.from("habits").select("organization_id, client_id").eq("id", parsed.data.habitId).maybeSingle();
  if (!h) return { error: "errors.forbidden" };
  const { error } = await supabase.from("habit_comments").insert({ organization_id: h.organization_id, habit_id: parsed.data.habitId, client_id: h.client_id, author_id: user.id, body: parsed.data.body });
  if (error) return { error: "errors.forbidden" };
  revalidateClient(h.client_id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Coach: Aktivitäten planen
// ---------------------------------------------------------------------------

export async function planActivityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({
    clientId: uuid, type: z.enum(ACTIVITY_TYPES), customType: z.string().trim().max(60), planned_date: isoDate,
    targetDuration: optNum(1440), targetDistance: optNum(1000), coachNote: z.string().trim().max(1000),
  }).safeParse({
    clientId: form.get("clientId"), type: form.get("type"), customType: form.get("customType") ?? "", planned_date: form.get("planned_date"),
    targetDuration: form.get("targetDuration") ?? "", targetDistance: form.get("targetDistance") ?? "", coachNote: form.get("coachNote") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  const { user, supabase, client } = await staffClient(p.clientId);
  if (!client) return { error: "errors.forbidden" };
  const { error } = await supabase.from("activities").insert({
    id: randomUUID(), organization_id: client.organization_id, client_id: client.id, activity_type: p.type,
    custom_type: p.type === "other" ? p.customType || null : null, status: "planned", planned_date: p.planned_date,
    target_duration_min: p.targetDuration || null, target_distance_km: p.targetDistance || null, coach_note: p.coachNote || null,
    planned_by: user.id, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidateClient(client.id);
  return { ok: true, message: "activities.saved" };
}

export async function deleteActivityAction(form: FormData) {
  await requireUser();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("activities").delete().eq("id", id);
  revalidateClient(clientId);
}

// ---------------------------------------------------------------------------
// Kunde
// ---------------------------------------------------------------------------

export async function logHabitAction(habitId: string, date: string, value: number | null): Promise<{ ok: boolean; error?: string }> {
  const { clientId, membership } = await requireClient();
  const parsed = z.object({ habitId: uuid, date: isoDate, value: z.number().finite().min(0).max(999999).nullable() }).safeParse({ habitId, date, value });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = parsed.data.value === null
    ? await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("log_date", date)
    : await supabase.from("habit_logs").upsert({ habit_id: habitId, log_date: date, organization_id: membership.organizationId, client_id: clientId, value: parsed.data.value });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/gewohnheiten");
  return { ok: true };
}

export async function logActivityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, clientId, membership } = await requireClient();
  const parsed = z.object({
    plannedId: z.union([z.literal(""), uuid]), type: z.enum(ACTIVITY_TYPES), customType: z.string().trim().max(60), performed_on: isoDate,
    duration: z.coerce.number().positive().max(1440), distance: optNum(1000), hr: optNum(250), rpe: optNum(10), steps: optNum(200000),
    notes: z.string().trim().max(2000),
  }).safeParse({
    plannedId: form.get("plannedId") ?? "", type: form.get("type"), customType: form.get("customType") ?? "", performed_on: form.get("performed_on"),
    duration: form.get("duration"), distance: form.get("distance") ?? "", hr: form.get("hr") ?? "", rpe: form.get("rpe") ?? "",
    steps: form.get("steps") ?? "", notes: form.get("notes") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  if (p.hr !== null && p.hr < 30) return { error: "errors.validation" };
  if (p.rpe !== null && p.rpe < 1) return { error: "errors.validation" };
  const values = {
    performed_on: p.performed_on, duration_min: p.duration, distance_km: p.distance, avg_heart_rate: p.hr === null ? null : Math.round(p.hr),
    rpe: p.rpe === null ? null : Math.round(p.rpe), steps: p.steps === null ? null : Math.round(p.steps), notes: p.notes || null, status: "completed",
  };
  const supabase = await createClient();
  const { error } = p.plannedId
    ? await supabase.from("activities").update(values).eq("id", p.plannedId).eq("client_id", clientId)
    : await supabase.from("activities").insert({
        id: randomUUID(), organization_id: membership.organizationId, client_id: clientId, activity_type: p.type,
        custom_type: p.type === "other" ? p.customType || null : null, created_by: user.id, ...values,
      });
  if (error) return { error: "errors.generic" };
  revalidateClient(clientId);
  return { ok: true, message: "activities.saved" };
}

export async function skipActivityAction(form: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("activities").update({ status: "skipped" }).eq("id", id).eq("client_id", clientId);
  revalidateClient(clientId);
}
