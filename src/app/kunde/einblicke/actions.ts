"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const done = (): Result => { revalidatePath("/kunde/einblicke"); revalidatePath("/kunde"); return { ok: true }; };
const berlinToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const plusDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// ---------- N11: Zeitkapsel ----------
const capsuleSchema = z.object({ id: uuid, message: z.string().trim().min(1).max(2000), weeks: z.union([z.literal(4), z.literal(8), z.literal(12), z.literal(26), z.literal(52)]) });

export async function sealCapsuleAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`capsule:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = capsuleSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  // Momentaufnahme: letztes Gewicht (nur die Zahl)
  const { data: w } = await supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "weight")
    .order("measured_on", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("time_capsules").insert({
    id: p.data.id, organization_id: membership.organizationId, client_id: clientId, message: p.data.message,
    open_on: plusDays(berlinToday(), p.data.weeks * 7), snapshot: w ? { weight: Number(w.value) } : {},
  });
  return error ? { ok: false, error: error.message.includes("time_capsule_limit") ? "errors.limitReached" : "errors.generic" } : done();
}

export async function openCapsuleAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("time_capsules").update({ opened_at: new Date().toISOString() }).eq("id", id).eq("client_id", clientId).is("opened_at", null);
  return error ? { ok: false, error: "errors.generic" } : done();
}

// ---------- N18: Kleidungs-Ziel ----------
const METRICS = ["waist", "hip", "chest", "thigh", "arm"] as const;
const goalSchema = z.object({
  id: uuid, label: z.string().trim().min(1).max(80), metric: z.enum(METRICS),
  start: z.number().min(20).max(300), target: z.number().min(20).max(300),
}).refine((g) => g.start !== g.target);

export async function createClothingGoalAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  const p = goalSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("clothing_goals").insert({
    id: p.data.id, organization_id: membership.organizationId, client_id: clientId, label: p.data.label,
    metric_key: p.data.metric, start_value: p.data.start, target_value: p.data.target,
  });
  if (error) return { ok: false, error: error.message.includes("clothing_goal_limit") ? "errors.limitReached" : "errors.generic" };
  // Startwert als Messung übernehmen, wenn es heute noch keine gibt
  const today = berlinToday();
  const { data: has } = await supabase.from("body_measurements").select("id").eq("client_id", clientId).eq("metric_key", p.data.metric).eq("measured_on", today).limit(1);
  if (!has?.length) {
    await supabase.from("body_measurements").insert({
      id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId, metric_key: p.data.metric,
      measured_on: today, value: p.data.start, created_by: user.id,
    });
  }
  return done();
}

const fitSchema = z.object({ id: uuid, fit: z.enum(["no", "tight", "fits"]) });

export async function logTryOnAction(payload: unknown): Promise<Result> {
  const { clientId } = await requireClient();
  const p = fitSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: g } = await supabase.from("clothing_goals").select("fit_log, achieved_at").eq("id", p.data.id).eq("client_id", clientId).maybeSingle();
  if (!g) return { ok: false, error: "errors.notFound" };
  const today = berlinToday();
  const log = (Array.isArray(g.fit_log) ? (g.fit_log as { date: string; fit: string }[]) : []).filter((e) => e.date !== today);
  const next = [...log, { date: today, fit: p.data.fit }].slice(-60);
  const { error } = await supabase.from("clothing_goals").update({
    fit_log: next, achieved_at: p.data.fit === "fits" ? (g.achieved_at ?? new Date().toISOString()) : g.achieved_at,
  }).eq("id", p.data.id).eq("client_id", clientId);
  return error ? { ok: false, error: "errors.generic" } : done();
}

export async function deleteClothingGoalAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("clothing_goals").delete().eq("id", id).eq("client_id", clientId);
  return error ? { ok: false, error: "errors.generic" } : done();
}
