"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requireUser } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { EXPERIMENT_METRICS } from "@/lib/everyday/everyday";

type Result = { ok: true } | { ok: false; error: string };

const snackSchema = z.object({
  enabled: z.boolean(),
  from_hour: z.number().int().min(5).max(22),
  to_hour: z.number().int().min(6).max(23),
  every_min: z.union([z.literal(45), z.literal(60), z.literal(90), z.literal(120)]),
  weekdays_only: z.boolean(),
}).refine((s) => s.to_hour > s.from_hour);

/** M10: Einstellungen der Bewegungs-Snacks speichern. */
export async function saveSnackSettingsAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`snacks:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = snackSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("move_snack_settings").upsert({ client_id: clientId, organization_id: membership.organizationId, ...p.data }, { onConflict: "client_id" });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/alltag");
  return { ok: true };
}

/** Große Ansicht: Gerätespezifisch per Cookie (wie das Farbschema), kein Datenbankeintrag. */
export async function setLargeViewAction(on: unknown): Promise<Result> {
  await requireUser();
  const p = z.boolean().safeParse(on);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const jar = await cookies();
  if (p.data) jar.set("cw_size", "large", { httpOnly: false, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  else jar.delete("cw_size");
  revalidatePath("/", "layout");
  return { ok: true };
}

const experimentSchema = z.object({
  title: z.string().trim().min(1).max(80),
  change: z.string().trim().max(300),
  metric: z.enum(EXPERIMENT_METRICS),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.union([z.literal(7), z.literal(14), z.literal(21), z.literal(28)]),
});

/** M1: Selbstversuch anlegen (höchstens 20, Trigger in der Datenbank). */
export async function createExperimentAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`experiment:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = experimentSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("self_experiments").insert({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId,
    title: p.data.title, change_text: p.data.change || null, metric: p.data.metric, start_date: p.data.start, days: p.data.days,
  });
  if (error) return { ok: false, error: error.message.includes("experiment_limit") ? "errors.limitReached" : "errors.generic" };
  revalidatePath("/kunde/alltag/selbstversuch");
  return { ok: true };
}

export async function deleteExperimentAction(id: unknown): Promise<Result> {
  const { clientId } = await requireClient();
  const p = z.string().uuid().safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("self_experiments").delete().eq("id", p.data).eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/alltag/selbstversuch");
  return { ok: true };
}
