"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { CRAVING_KINDS } from "@/lib/nutrition/tools";

type Result = { ok: true } | { ok: false; error: string };

const pantrySchema = z.object({
  name: z.string().trim().min(1).max(80),
  quantity: z.number().positive().max(100000).nullable(),
  unit: z.string().trim().max(12).nullable(),
  bestBefore: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

/** Vorrat: Lebensmittel hinzufügen (höchstens 200 je Kunde, Trigger in der Datenbank). */
export async function addPantryAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`pantry:${user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = pantrySchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("pantry_items").insert({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId, name: p.data.name,
    quantity: p.data.quantity == null ? null : Math.round(p.data.quantity * 10) / 10, unit: p.data.unit || null, best_before: p.data.bestBefore,
  });
  if (error) return { ok: false, error: error.message.includes("pantry_limit") ? "errors.limitReached" : "errors.generic" };
  revalidatePath("/kunde/ernaehrung/vorrat");
  revalidatePath("/kunde/ernaehrung/einkaufsliste");
  return { ok: true };
}

/** Vorrat: Eintrag entfernen. */
export async function removePantryAction(id: unknown): Promise<Result> {
  const { clientId } = await requireClient();
  const p = z.string().uuid().safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("pantry_items").delete().eq("id", p.data).eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung/vorrat");
  revalidatePath("/kunde/ernaehrung/einkaufsliste");
  return { ok: true };
}

const cravingSchema = z.object({
  kind: z.enum(CRAVING_KINDS),
  intensity: z.number().int().min(1).max(10),
  afterIntensity: z.number().int().min(1).max(10).nullable(),
  outcome: z.enum(["passed", "swapped", "ate"]).nullable(),
});

/** M9 Heißhunger-SOS: Verlauf speichern. */
export async function saveCravingAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`craving:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = cravingSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("craving_logs").insert({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId,
    kind: p.data.kind, intensity: p.data.intensity, after_intensity: p.data.afterIntensity, outcome: p.data.outcome,
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung/heisshunger");
  return { ok: true };
}

const caffeineSchema = z.object({
  kind: z.enum(["espresso", "coffee", "coldBrew", "blackTea", "greenTea", "cola", "energy", "preworkout", "custom"]),
  mg: z.number().int().min(1).max(1000),
  takenAt: z.string().datetime({ offset: true }),
});

/** Koffein-Uhr: Dosis eintragen (höchstens 30 in 24 Stunden, Trigger in der Datenbank). */
export async function addCaffeineAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`caffeine:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = caffeineSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const at = new Date(p.data.takenAt).getTime();
  // Nicht weiter als 2 Tage zurück und nicht in der Zukunft (5 Minuten Spielraum für Uhren)
  if (at > Date.now() + 5 * 60_000 || at < Date.now() - 2 * 86_400_000) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("caffeine_logs").insert({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId, taken_at: new Date(at).toISOString(), mg: p.data.mg, kind: p.data.kind,
  });
  if (error) return { ok: false, error: error.message.includes("caffeine_limit") ? "errors.limitReached" : "errors.generic" };
  revalidatePath("/kunde/ernaehrung/koffein");
  return { ok: true };
}

/** Koffein-Uhr: Eintrag entfernen. */
export async function removeCaffeineAction(id: unknown): Promise<Result> {
  const { clientId } = await requireClient();
  const p = z.string().uuid().safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("caffeine_logs").delete().eq("id", p.data).eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung/koffein");
  return { ok: true };
}
