"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { REWARD_METRICS } from "@/lib/rewards";

type Result = { ok: true; id?: string } | { ok: false; error: string };

const machineSchema = z.object({
  exerciseId: z.string().uuid(),
  gym: z.string().trim().max(40),
  settings: z.string().trim().min(1).max(200),
});

/** Geräte-Gedächtnis: Einstellung je Übung und Studio speichern (gleiches Studio überschreibt). */
export async function saveMachineSettingAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`machine:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = machineSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("machine_settings").select("id")
    .eq("client_id", clientId).eq("exercise_id", p.data.exerciseId).eq("gym", p.data.gym).maybeSingle();
  const { error } = existing
    ? await supabase.from("machine_settings").update({ settings: p.data.settings }).eq("id", existing.id)
    : await supabase.from("machine_settings").insert({
      id: randomUUID(), organization_id: membership.organizationId, client_id: clientId,
      exercise_id: p.data.exerciseId, gym: p.data.gym, settings: p.data.settings,
    });
  if (error) return { ok: false, error: error.message.includes("machine_settings_limit") ? "errors.limitReached" : "errors.generic" };
  revalidatePath("/kunde/training/geraete");
  return { ok: true };
}

export async function removeMachineSettingAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("machine_settings").delete().eq("id", id).eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/geraete");
  return { ok: true };
}

const rewardSchema = z.object({
  title: z.string().trim().min(1).max(80),
  metric: z.enum(REWARD_METRICS),
  target: z.number().int().min(1).max(100000),
});

/** Eigene Belohnung anlegen; der Fortschritt zählt ab heute. */
export async function createRewardAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`reward:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = rewardSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const id = randomUUID();
  const { error } = await supabase.from("client_rewards").insert({
    id, organization_id: membership.organizationId, client_id: clientId, title: p.data.title, metric: p.data.metric, target: p.data.target,
  });
  if (error) return { ok: false, error: error.message.includes("reward_limit") ? "gymTools.rewards.limit" : "errors.generic" };
  revalidatePath("/kunde/belohnungen");
  return { ok: true, id };
}

export async function claimRewardAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_rewards").update({ claimed_at: new Date().toISOString() })
    .eq("id", id).eq("client_id", clientId).is("claimed_at", null);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/belohnungen");
  return { ok: true };
}

export async function removeRewardAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_rewards").delete().eq("id", id).eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/belohnungen");
  return { ok: true };
}
