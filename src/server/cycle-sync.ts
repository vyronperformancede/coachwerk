import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadOrgFeatures } from "@/server/billing";
import { addDays, cycleAdvice, cyclePhase, parseCycleType, type CycleAdvice, type CycleEntryLite, type CycleSettingsLite, type PhaseResult } from "@/lib/cycle/phase";

export const CYCLE_SETTINGS_COLS = "enabled_at, cycle_type, avg_cycle_length, period_length, last_period_start, adapt_training, adapt_nutrition, luteal_kcal, sync_consent_at";

export interface CycleState { settings: CycleSettingsLite; info: PhaseResult; advice: CycleAdvice; today: CycleEntryLite | null }

export const toCycleSettings = (row: {
  cycle_type: string; avg_cycle_length: number; period_length: number; last_period_start: string | null;
  adapt_training: boolean; adapt_nutrition: boolean; luteal_kcal: number; sync_consent_at: string | null;
}): CycleSettingsLite => ({ ...row, cycle_type: parseCycleType(row.cycle_type) });

/**
 * Zyklusphase und Vorschlag für einen Tag. `null`, wenn das Modul (Tarif + globaler Schalter) aus ist
 * oder der Tracker nicht aktiviert wurde. RLS sorgt dafür, dass nur die Kundin selbst oder freigegebene
 * Teammitglieder lesen können.
 */
export async function loadCycleState(clientId: string, organizationId: string, date: string): Promise<CycleState | null> {
  if (!(await loadOrgFeatures(organizationId)).has("cycle_tracking")) return null;
  const supabase = await createClient();
  const [{ data: row }, { data: entries }] = await Promise.all([
    supabase.from("cycle_settings").select(CYCLE_SETTINGS_COLS).eq("client_id", clientId).maybeSingle(),
    // ~7 Zyklen reichen für die Durchschnittslänge
    supabase.from("cycle_entries").select("entry_date, flow, wellbeing").eq("client_id", clientId)
      .gte("entry_date", addDays(date, -320)).lte("entry_date", date).order("entry_date").limit(400),
  ]);
  if (!row) return null;
  const settings = toCycleSettings(row);
  const list = entries ?? [];
  const info = cyclePhase(settings, list, date);
  const today = list.find((e) => e.entry_date === date) ?? null;
  return { settings, info, advice: cycleAdvice(info, settings, today), today };
}

/** Nur für die Kundin selbst: Anpassungen eingeschaltet und Einwilligung vorhanden. */
export async function loadOwnCycleSync(clientId: string, organizationId: string, date: string) {
  const state = await loadCycleState(clientId, organizationId, date);
  if (!state || !state.settings.sync_consent_at) return null;
  return state;
}
