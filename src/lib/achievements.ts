/**
 * Erfolge und Abzeichen: Darstellung des Katalogs (reine Funktionen, getestet).
 * Freischalten und Kennzahlen passieren ausschließlich in der Datenbank
 * (`sync_achievements`, `achievement_progress`), hier wird nur aufbereitet.
 */

export const ACHIEVEMENT_METRICS = [
  "workouts", "workout_week_streak", "record_exercises", "volume_kg",
  "habit_checks", "activities", "activity_km", "checkins", "nutrition_days", "nutrition_streak",
] as const;
export type AchievementMetric = (typeof ACHIEVEMENT_METRICS)[number];

/** Bereich je Kennzahl (für Filter und Hilfe), nach Modulen der Kunden-App */
export const METRIC_AREA: Record<AchievementMetric, "training" | "habits" | "activities" | "checkins" | "nutrition"> = {
  workouts: "training", workout_week_streak: "training", record_exercises: "training", volume_kg: "training",
  habit_checks: "habits", activities: "activities", activity_km: "activities", checkins: "checkins",
  nutrition_days: "nutrition", nutrition_streak: "nutrition",
};

/** Symbol je Kennzahl (lucide-react-Name) */
export const METRIC_ICON: Record<AchievementMetric, string> = {
  workouts: "Dumbbell", workout_week_streak: "Flame", record_exercises: "Trophy", volume_kg: "Weight",
  habit_checks: "ListTodo", activities: "Footprints", activity_km: "Route", checkins: "ClipboardCheck",
  nutrition_days: "Salad", nutrition_streak: "CalendarCheck",
};

export interface AchievementDef { key: string; metric: string; threshold: number; tier: number; sort_order: number }
export interface UnlockedRow { achievement_key: string; unlocked_at: string; seen_at: string | null }

export interface BadgeView {
  key: string;
  threshold: number;
  tier: number;
  unlockedAt: string | null;
  isNew: boolean;
}

export interface MetricView {
  metric: AchievementMetric;
  value: number;
  badges: BadgeView[];
  unlocked: number;
  /** Nächste Stufe (null = alle erreicht) */
  next: number | null;
  /** Fortschritt zur nächsten Stufe in Prozent (0–100), ab der zuletzt erreichten Stufe gerechnet */
  progress: number;
}

const isMetric = (m: string): m is AchievementMetric => (ACHIEVEMENT_METRICS as readonly string[]).includes(m);

/** Katalog + Freischaltungen + Kennzahlen zu einer Ansicht je Kennzahl zusammenführen. */
export function buildAchievementView(defs: AchievementDef[], unlocked: UnlockedRow[], values: Partial<Record<string, number>>): MetricView[] {
  const byKey = new Map(unlocked.map((u) => [u.achievement_key, u]));
  const groups = new Map<AchievementMetric, AchievementDef[]>();
  for (const d of [...defs].sort((a, b) => a.sort_order - b.sort_order)) {
    if (!isMetric(d.metric)) continue;
    groups.set(d.metric, [...(groups.get(d.metric) ?? []), d]);
  }
  return ACHIEVEMENT_METRICS.filter((m) => groups.has(m)).map((metric) => {
    const value = Number(values[metric] ?? 0);
    const badges = groups.get(metric)!.map((d) => {
      const u = byKey.get(d.key);
      return { key: d.key, threshold: Number(d.threshold), tier: d.tier, unlockedAt: u?.unlocked_at ?? null, isNew: Boolean(u && !u.seen_at) };
    });
    const unlockedCount = badges.filter((b) => b.unlockedAt).length;
    const nextBadge = badges.find((b) => !b.unlockedAt) ?? null;
    const prevThreshold = [...badges].reverse().find((b) => b.unlockedAt)?.threshold ?? 0;
    const progress = nextBadge
      ? Math.max(0, Math.min(100, Math.floor(((value - prevThreshold) / (nextBadge.threshold - prevThreshold)) * 100)))
      : 100;
    return { metric, value, badges, unlocked: unlockedCount, next: nextBadge?.threshold ?? null, progress };
  });
}

/** Neue (noch nicht gesehene) Abzeichen, neueste Stufe je Kennzahl zuerst. */
export function newBadges(view: MetricView[]): { metric: AchievementMetric; badge: BadgeView }[] {
  return view.flatMap((m) => m.badges.filter((b) => b.isNew).map((badge) => ({ metric: m.metric, badge })))
    .sort((a, b) => b.badge.tier - a.badge.tier);
}

/** Zuletzt freigeschaltete Abzeichen (für Kundenakte/Startseite). */
export function recentBadges(view: MetricView[], limit = 5): { metric: AchievementMetric; badge: BadgeView }[] {
  return view.flatMap((m) => m.badges.filter((b) => b.unlockedAt).map((badge) => ({ metric: m.metric, badge })))
    .sort((a, b) => b.badge.unlockedAt!.localeCompare(a.badge.unlockedAt!) || b.badge.tier - a.badge.tier)
    .slice(0, limit);
}

/** Anzeige-Wert der Schwelle: Volumen in Tonnen ab 1.000 kg, sonst ganze Zahl. */
export function thresholdDisplay(metric: AchievementMetric, threshold: number): { value: number; unit: "t" | "kg" | "km" | null } {
  if (metric === "volume_kg") return threshold >= 1000 ? { value: threshold / 1000, unit: "t" } : { value: threshold, unit: "kg" };
  if (metric === "activity_km") return { value: threshold, unit: "km" };
  return { value: threshold, unit: null };
}

/** Farbe der Stufe: 1–2 Bronze, 3–4 Silber, 5+ Gold */
export function tierTone(tier: number): "bronze" | "silver" | "gold" {
  return tier >= 5 ? "gold" : tier >= 3 ? "silver" : "bronze";
}
