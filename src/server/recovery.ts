import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ADJUST, addDays, BASELINE_DAYS, recoveryFor, type Adjustment, type RecoveryLog, type RecoveryResult } from "@/lib/recovery/score";

export const RECOVERY_LOG_COLS = "log_date, sleep_minutes, resting_hr, hrv_ms, source";

export interface RecoverySettingsRow { consent_at: string; adapt_training: boolean }
export interface RecoveryState {
  settings: RecoverySettingsRow;
  today: (RecoveryLog & { source: string }) | null;
  logs: (RecoveryLog & { source: string })[];
  result: RecoveryResult;
  /** Vorschlag fürs heutige Training (grün = nichts). `auto`: an roten Tagen startet das Training automatisch leichter. */
  adjust: Adjustment & { auto: boolean };
}

/** Ist die Erholungsampel global eingeschaltet? (öffentlich lesbar, auch für Besucher) */
export async function recoveryModuleEnabled(): Promise<boolean> {
  const supabase = await createClient();
  return (await supabase.rpc("recovery_module_enabled")).data === true;
}

/**
 * Ampel für einen Tag. `null`, wenn der Kunde die Erholungsampel nicht aktiviert hat, das Modul aus ist oder
 * (für Coaches) keine Freigabe besteht – RLS entscheidet, was gelesen werden kann.
 */
export async function loadRecoveryState(clientId: string, date: string, opts: { withFeel?: boolean } = {}): Promise<RecoveryState | null> {
  const supabase = await createClient();
  const [{ data: settings }, { data: logs }, feelRes] = await Promise.all([
    supabase.from("recovery_settings").select("consent_at, adapt_training").eq("client_id", clientId).maybeSingle(),
    supabase.from("recovery_logs").select(RECOVERY_LOG_COLS).eq("client_id", clientId)
      .gte("log_date", addDays(date, -(BASELINE_DAYS + 14))).lte("log_date", date).order("log_date").limit(60),
    opts.withFeel ? supabase.from("daily_checks").select("energy, sleep").eq("client_id", clientId).eq("log_date", date).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!settings) return null;
  // Modul aus: Werte sind per RLS nicht lesbar; die Einstellungen allein zeigen dann keine Ampel
  if (!(await recoveryModuleEnabled())) return null;
  const list = logs ?? [];
  const today = list.find((l) => l.log_date === date) ?? null;
  const result = recoveryFor(today, list, date, feelRes.data);
  const base = result.light ? ADJUST[result.light] : ADJUST.green;
  return { settings, today, logs: list, result, adjust: { ...base, auto: result.light === "red" && settings.adapt_training } };
}
