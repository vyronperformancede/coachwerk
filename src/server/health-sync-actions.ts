"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { generateRecoveryToken } from "@/lib/recovery/token";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const payload = z.object({
  measurements: z.array(z.object({ metric: z.enum(["steps", "weight"]), day, value: z.number().finite().min(0).max(200_000) })).max(400),
  workouts: z.array(z.object({
    id: z.string().min(1).max(80),
    type: z.enum(["running", "cycling", "elliptical", "treadmill", "stairmaster", "walking", "rowing", "swimming", "other"]),
    label: z.string().max(60).optional(),
    day,
    minutes: z.number().finite().gt(0).max(1440),
    km: z.number().finite().min(0).max(1000).optional(),
  })).max(200),
});

const revalidate = () => { for (const p of ["/kunde/fortschritt", "/kunde/aktivitaeten", "/kunde", "/kunde/apple-health"]) revalidatePath(p); };

/** Werte aus Apple Health (iPhone-App) in die eigene Kundenakte übernehmen; Prüfung zusätzlich in der RPC. */
export async function importHealthDataAction(data: unknown): Promise<ActionState> {
  const { clientId } = await requireClient();
  const parsed = payload.safeParse(data);
  if (!parsed.success) return { error: "errors.validation" };
  const { measurements, workouts } = parsed.data;
  if (!measurements.length && !workouts.length) return { ok: true, message: "healthSync.nothing", data: { measurements: "0", workouts: "0" } };
  const supabase = await createClient();
  const { data: res, error } = await supabase.rpc("health_import", { p_client: clientId, p_measurements: measurements, p_workouts: workouts });
  if (error) return { error: "healthSync.failed" };
  const r = (res ?? {}) as { measurements?: number; workouts?: number };
  revalidate();
  return { ok: true, message: "healthSync.synced", data: { measurements: String(r.measurements ?? 0), workouts: String(r.workouts ?? 0) } };
}

/** Alle aus Apple Health übernommenen Messwerte (Schritte, Gewicht) der eigenen Akte löschen. */
export async function deleteHealthDataAction(): Promise<ActionState> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.from("body_measurements").delete().eq("client_id", clientId).eq("source", "health");
  if (error) return { error: "errors.generic" };
  revalidate();
  return { ok: true, message: "healthSync.removed" };
}

/**
 * iPhone-App: eigener Schlüssel für den Hintergrund-Abgleich der Erholungswerte (Schlaf, Ruhepuls, HRV).
 * Der Klartext geht genau einmal an die App (Schlüsselbund des Geräts); gespeichert ist nur der Hash.
 */
export async function enableHealthBackgroundAction(): Promise<ActionState> {
  const { clientId } = await requireClient();
  const { token, hash } = generateRecoveryToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_recovery_app_token", { p_client: clientId, p_hash: hash });
  if (error) return { error: "healthSync.background.failed" };
  return { ok: true, data: { token } };
}

export async function disableHealthBackgroundAction(): Promise<ActionState> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_recovery_app_token", { p_client: clientId });
  if (error) return { error: "errors.generic" };
  return { ok: true };
}
