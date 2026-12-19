/**
 * Apple Health in der iPhone-App: Rohdaten des Health-Plugins (@capgo/capacitor-health) in das Format der RPC
 * `health_import` umwandeln. Reine Funktionen, damit sie ohne Gerät testbar sind.
 */

export type SyncKind = "steps" | "weight" | "workouts" | "recovery";
export const SYNC_KINDS: readonly SyncKind[] = ["steps", "weight", "workouts", "recovery"];

export interface SyncPrefs { steps: boolean; weight: boolean; workouts: boolean; recovery: boolean; linked: boolean; last: number | null }
export const SYNC_PREFS_KEY = "ai1.health.sync";
export const DEFAULT_PREFS: SyncPrefs = { steps: true, weight: true, workouts: true, recovery: true, linked: false, last: null };
/** Automatischer Abgleich beim Öffnen höchstens alle 3 Stunden, je 30 Tage zurück. */
export const AUTO_INTERVAL_MS = 3 * 3_600_000;
export const SYNC_DAYS = 30;

export function parsePrefs(raw: string | null): SyncPrefs {
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const p = JSON.parse(raw) as Partial<SyncPrefs>;
    return {
      steps: p.steps !== false, weight: p.weight !== false, workouts: p.workouts !== false, recovery: p.recovery !== false,
      linked: p.linked === true, last: typeof p.last === "number" && Number.isFinite(p.last) ? p.last : null,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export const dueForAutoSync = (prefs: SyncPrefs, now: number) => prefs.linked && (prefs.last == null || now - prefs.last >= AUTO_INTERVAL_MS);

/** Kalendertag in Ortszeit des Geräts (JJJJ-MM-TT). */
export function localDay(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface Measurement { metric: "steps" | "weight"; day: string; value: number }

/** Schritte: Tagessummen aus `queryAggregated` (Bucket „day“). Tage mit 0 werden ausgelassen. */
export function stepsFromAggregated(samples: { startDate: string; value?: number; values?: { sum?: number } }[]): Measurement[] {
  const out = new Map<string, number>();
  for (const s of samples) {
    const day = localDay(s.startDate);
    const v = s.values?.sum ?? s.value;
    if (!day || typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > 200_000) continue;
    out.set(day, Math.round((out.get(day) ?? 0) + v));
  }
  return [...out].map(([day, value]) => ({ metric: "steps" as const, day, value: Math.min(value, 200_000) }));
}

/** Gewicht: je Tag der letzte Messwert (kg). */
export function weightFromSamples(samples: { startDate: string; value: number; unit?: string }[]): Measurement[] {
  const latest = new Map<string, { t: number; v: number }>();
  for (const s of samples) {
    const day = localDay(s.startDate);
    let v = s.value;
    if (s.unit === "gram") v = v / 1000;
    if (!day || !Number.isFinite(v) || v < 20 || v > 400) continue;
    const t = new Date(s.startDate).getTime();
    const prev = latest.get(day);
    if (!prev || t >= prev.t) latest.set(day, { t, v: Math.round(v * 100) / 100 });
  }
  return [...latest].map(([day, { v }]) => ({ metric: "weight" as const, day, value: v }));
}

/** Aktivitätstypen der Tabelle `activities`. */
type ActivityType = "running" | "cycling" | "elliptical" | "treadmill" | "stairmaster" | "walking" | "rowing" | "swimming" | "other";
const TYPE_MAP: Record<string, ActivityType> = {
  running: "running", trackAndField: "running", wheelchairRunPace: "running",
  runningTreadmill: "treadmill",
  cycling: "cycling", bikingStationary: "cycling", handCycling: "cycling",
  elliptical: "elliptical",
  stairClimbing: "stairmaster", stairs: "stairmaster", stairClimbingMachine: "stairmaster", stepTraining: "stairmaster",
  walking: "walking", hiking: "walking", wheelchairWalkPace: "walking",
  rowing: "rowing", rowingMachine: "rowing", paddleSports: "rowing", paddling: "rowing",
  swimming: "swimming", swimmingPool: "swimming", swimmingOpenWater: "swimming",
};

/** Typen mit eigener Übersetzung (healthSync.workoutTypes); alle anderen über workoutLabel. */
export const LABELLED_WORKOUTS = ["traditionalStrengthTraining", "functionalStrengthTraining", "highIntensityIntervalTraining", "crossTraining", "coreTraining", "yoga", "pilates", "mixedCardio", "boxing", "dance", "flexibility", "cooldown", "soccer", "tennis", "basketball", "martialArts", "climbing", "jumpRope"] as const;

/** Bezeichnung für „Sonstiges“: aus dem HealthKit-Typ lesbar gemacht (z. B. traditionalStrengthTraining → Traditional Strength Training). */
export const workoutLabel = (type: string) => type.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).slice(0, 60);

export interface WorkoutRow { id: string; type: ActivityType; label?: string; day: string; minutes: number; km?: number }

export function workoutsFromHealth(list: { workoutType: string; duration: number; totalDistance?: number; startDate: string; platformId?: string }[],
  label: (type: string) => string = workoutLabel): WorkoutRow[] {
  const out: WorkoutRow[] = [];
  for (const w of list) {
    const day = localDay(w.startDate);
    const minutes = Math.round((w.duration / 60) * 10) / 10;
    if (!day || !w.platformId || !Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) continue;
    const type = TYPE_MAP[w.workoutType] ?? "other";
    const km = typeof w.totalDistance === "number" && w.totalDistance > 0 ? Math.round(w.totalDistance / 10) / 100 : undefined;
    out.push({ id: w.platformId.slice(0, 80), type, ...(type === "other" ? { label: label(w.workoutType).slice(0, 60) } : {}), day, minutes,
      ...(km != null && km <= 1000 ? { km } : {}) });
  }
  return out;
}
