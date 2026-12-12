import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadOrgFeatures } from "@/server/billing";
import { aiStatus } from "@/server/ai";

/**
 * Status „Laborbefund per KI auslesen“ für den angemeldeten Kunden.
 * - off: Anbieter, globaler Schalter, Tarif oder Laborwerte-Modul fehlen (Funktion unsichtbar)
 * - org_disabled: Coach-Organisation hat die Funktion nicht aktiviert (Funktion unsichtbar)
 * - no_consent: Kunde hat (noch) nicht eingewilligt (Einwilligung wird angeboten)
 * - ready: Auslesen möglich
 */
export type LabAiState = "off" | "org_disabled" | "no_consent" | "ready";

export async function labAiState(organizationId: string, personal: boolean): Promise<LabAiState> {
  if (!aiStatus().available) return "off";
  if (!(await loadOrgFeatures(organizationId)).has("lab_ai")) return "off";
  const supabase = await createClient();
  if (!personal) {
    const { data } = await supabase.from("organization_ai_settings").select("lab_import_enabled").eq("organization_id", organizationId).maybeSingle();
    if (!data?.lab_import_enabled) return "org_disabled";
  }
  const { data: consent } = await supabase.rpc("my_lab_ai_consent");
  return consent ? "ready" : "no_consent";
}
