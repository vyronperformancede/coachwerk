import { nativePlugin, isNativeIos } from "@/lib/native/bridge";
import { aggregateRecoveryDays, type HealthSampleLike } from "@/lib/recovery/apple-health";
import {
  parsePrefs, stepsFromAggregated, weightFromSamples, workoutsFromHealth, SYNC_DAYS, SYNC_PREFS_KEY, type SyncPrefs,
} from "@/lib/native/health-sync";
import { importHealthDataAction } from "@/server/health-sync-actions";
import { importAppleHealthAction } from "@/server/recovery-actions";

type Health = {
  isAvailable(): Promise<{ available: boolean }>;
  requestAuthorization(o: { read: string[] }): Promise<unknown>;
  readSamples(o: { dataType: string; startDate: string; endDate: string; limit: number }): Promise<{ samples: (HealthSampleLike & { unit?: string })[] }>;
  queryAggregated(o: { dataType: string; startDate: string; endDate: string; bucket: "day"; aggregation: "sum" }): Promise<{ samples: { startDate: string; value?: number; values?: { sum?: number } }[] }>;
  queryWorkouts(o: { startDate: string; endDate: string; limit: number }): Promise<{ workouts: { workoutType: string; duration: number; totalDistance?: number; startDate: string; platformId?: string }[] }>;
};

export const loadPrefs = (): SyncPrefs => parsePrefs(typeof localStorage === "undefined" ? null : localStorage.getItem(SYNC_PREFS_KEY));
export const savePrefs = (p: SyncPrefs) => { try { localStorage.setItem(SYNC_PREFS_KEY, JSON.stringify(p)); } catch { /* privater Modus */ } };

/** Health-Plugin, wenn die Seite in der iPhone-App läuft und Apple Health verfügbar ist. */
export async function healthPlugin(): Promise<Health | null> {
  if (!isNativeIos()) return null;
  const h = nativePlugin<Health>("Health");
  if (!h) return null;
  try { return (await h.isAvailable()).available ? h : null; } catch { return null; }
}

const RECOVERY_TYPES = ["sleep", "restingHeartRate", "heartRateVariability"] as const;

export interface SyncResult { measurements: number; workouts: number; recovery: number; failed: boolean }

/**
 * Liest die gewählten Werte der letzten 30 Tage und übernimmt sie. `ask` fragt die Health-Freigabe an
 * (beim ersten Verbinden oder wenn neue Arten dazukommen); iOS zeigt den Dialog nur für noch nie gefragte Arten.
 */
export async function runHealthSync(h: Health, prefs: SyncPrefs, opts: { ask: boolean; label: (type: string) => string }): Promise<SyncResult> {
  const read = [
    ...(prefs.steps ? ["steps"] : []), ...(prefs.weight ? ["weight"] : []), ...(prefs.workouts ? ["workouts"] : []),
    ...(prefs.recovery ? RECOVERY_TYPES : []),
  ];
  const res: SyncResult = { measurements: 0, workouts: 0, recovery: 0, failed: false };
  if (!read.length) return res;
  if (opts.ask) await h.requestAuthorization({ read });
  const endDate = new Date().toISOString();
  const startDate = new Date(Date.now() - SYNC_DAYS * 86_400_000).toISOString();
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => { res.failed = true; return fallback; });

  const [steps, weight, workouts] = await Promise.all([
    prefs.steps ? safe(h.queryAggregated({ dataType: "steps", startDate, endDate, bucket: "day", aggregation: "sum" }).then((r) => stepsFromAggregated(r.samples ?? [])), []) : [],
    prefs.weight ? safe(h.readSamples({ dataType: "weight", startDate, endDate, limit: 1000 }).then((r) => weightFromSamples(r.samples ?? [])), []) : [],
    prefs.workouts ? safe(h.queryWorkouts({ startDate, endDate, limit: 200 }).then((r) => workoutsFromHealth(r.workouts ?? [], opts.label)), []) : [],
  ]);
  if (steps.length || weight.length || workouts.length) {
    const r = await importHealthDataAction({ measurements: [...steps, ...weight], workouts });
    if (r.error) res.failed = true;
    else { res.measurements = Number(r.data?.measurements ?? 0); res.workouts = Number(r.data?.workouts ?? 0); }
  }
  if (prefs.recovery) {
    const recStart = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const [sleep, restingHr, hrv] = await Promise.all(RECOVERY_TYPES.map((dataType) =>
      h.readSamples({ dataType, startDate: recStart, endDate, limit: 5000 }).then((r) => r.samples ?? []).catch(() => [])));
    const days = aggregateRecoveryDays({ sleep, restingHr, hrv });
    if (days.length) {
      const r = await importAppleHealthAction(days);
      // Erholungsampel aus: kein Fehler für den Abgleich der übrigen Werte
      if (!r.error) res.recovery = Number(r.data?.count ?? 0);
    }
  }
  return res;
}
