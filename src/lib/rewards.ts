/** Eigene Belohnungen: Kennzahlen und Fortschritt (reine Berechnung). */
export const REWARD_METRICS = ["workouts", "training_minutes", "run_km", "checkins"] as const;
export type RewardMetric = (typeof REWARD_METRICS)[number];

export interface RewardData {
  /** abgeschlossene Trainings: Startzeit (ISO) und Dauer in Minuten */
  sessions: { day: string; minutes: number }[];
  /** erledigte Cardio-Einheiten */
  activities: { day: string; type: string; minutes: number; km: number }[];
  /** eingereichte Check-ins (Tag) */
  checkins: string[];
}

const RUN_TYPES = new Set(["running", "treadmill"]);

/** Erreichter Wert einer Kennzahl ab einem Starttag (einschließlich). */
export function rewardProgress(metric: RewardMetric, since: string, d: RewardData): number {
  const s = d.sessions.filter((x) => x.day >= since);
  const a = d.activities.filter((x) => x.day >= since);
  switch (metric) {
    case "workouts": return s.length;
    case "training_minutes": return Math.round(s.reduce((n, x) => n + x.minutes, 0) + a.reduce((n, x) => n + x.minutes, 0));
    case "run_km": return Math.round(a.filter((x) => RUN_TYPES.has(x.type)).reduce((n, x) => n + x.km, 0) * 10) / 10;
    case "checkins": return d.checkins.filter((x) => x >= since).length;
  }
}

/** Minuten eines Trainings aus Start, Ende und Pause (begrenzt auf 0–300). */
export function sessionMinutes(startedAt: string, finishedAt: string | null, pausedSeconds: number): number {
  if (!finishedAt) return 0;
  const m = (Date.parse(finishedAt) - Date.parse(startedAt) - pausedSeconds * 1000) / 60_000;
  return Number.isFinite(m) ? Math.min(300, Math.max(0, Math.round(m))) : 0;
}
