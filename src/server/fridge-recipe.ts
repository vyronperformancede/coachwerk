import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/server/ai";

/**
 * Status „Kühlschrank-Rezept“ für die angemeldete Person (gleiche Zustände wie der Speisekarten-Scanner).
 * - off: Anbieter, globaler Schalter oder Tarif fehlen (Funktion unsichtbar)
 * - trial: im Testzeitraum gesperrt (Funktion unsichtbar)
 * - no_consent: Einwilligung fehlt (wird auf der Seite angeboten)
 * - limit: Monatslimit erreicht
 * - ready: Vorschläge möglich
 */
export type FridgeState = "off" | "trial" | "no_consent" | "limit" | "ready";
export interface FridgeStatus { state: FridgeState; used: number; limit: number }

export async function fridgeRecipeStatus(organizationId: string): Promise<FridgeStatus> {
  if (!aiStatus().available) return { state: "off", used: 0, limit: 0 };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_fridge_recipe_status", { p_org: organizationId });
  if (error || !data) return { state: "off", used: 0, limit: 0 };
  const s = data as { available: boolean; reason: string | null; consent: boolean; used: number; limit: number };
  const base = { used: Number(s.used) || 0, limit: Number(s.limit) || 0 };
  if (!s.available) return { state: s.reason === "trial" ? "trial" : "off", ...base };
  if (!s.consent) return { state: "no_consent", ...base };
  if (base.used >= base.limit) return { state: "limit", ...base };
  return { state: "ready", ...base };
}
