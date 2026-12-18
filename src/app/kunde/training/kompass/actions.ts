"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { isoDateInTz } from "@/server/training";
import { LIMIT_AREAS, MUSCLES } from "@/lib/compass/training";

type Result = { ok: true } | { ok: false; error: string };

const sorenessSchema = z.object({
  levels: z.record(z.enum(MUSCLES), z.union([z.literal(1), z.literal(2), z.literal(3)])),
});

/** M6: Muskelkater für heute speichern (leere Auswahl löscht den Eintrag). */
export async function saveSorenessAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`soreness:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = sorenessSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const { error } = Object.keys(p.data.levels).length
    ? await supabase.from("soreness_logs").upsert({ organization_id: membership.organizationId, client_id: clientId, log_date: today, levels: p.data.levels }, { onConflict: "client_id,log_date" })
    : await supabase.from("soreness_logs").delete().eq("client_id", clientId).eq("log_date", today);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/kompass");
  revalidatePath("/kunde/training");
  return { ok: true };
}

const limitsSchema = z.object({
  areas: z.array(z.enum(LIMIT_AREAS)).max(8),
  note: z.string().trim().max(300),
});

/** Reha-Modus: Beschwerde-Bereiche speichern (keine Bereiche und keine Notiz löscht den Eintrag). */
export async function saveLimitsAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`limits:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = limitsSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const areas = [...new Set(p.data.areas)];
  const { error } = areas.length || p.data.note
    ? await supabase.from("body_limits").upsert({ organization_id: membership.organizationId, client_id: clientId, areas, note: p.data.note }, { onConflict: "client_id" })
    : await supabase.from("body_limits").delete().eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/kompass");
  return { ok: true };
}

const targetSchema = z.object({ exerciseId: z.string().uuid(), targetKg: z.number().min(1).max(1000) });

/** M7: Kraftziel für eine Übung setzen oder ändern. */
export async function saveStrengthTargetAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`strength-target:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = targetSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("strength_targets").upsert({
    organization_id: membership.organizationId, client_id: clientId, exercise_id: p.data.exerciseId, target_kg: Math.round(p.data.targetKg * 10) / 10,
  }, { onConflict: "client_id,exercise_id" });
  if (error) return { ok: false, error: error.message.includes("strength_target_limit") ? "errors.limitReached" : "errors.generic" };
  revalidatePath("/kunde/training/rekorde");
  return { ok: true };
}

export async function removeStrengthTargetAction(exerciseId: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(exerciseId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("strength_targets").delete().eq("client_id", clientId).eq("exercise_id", exerciseId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/rekorde");
  return { ok: true };
}
