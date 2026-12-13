import { CalendarCheck, ClipboardCheck, Dumbbell, Flame, Footprints, ListTodo, Lock, Route, Salad, Trophy, Weight } from "lucide-react";
import type { TranslateFn, MessageKey } from "@/i18n/translate";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import { cn } from "@/components/ui/cn";
import { METRIC_ICON, thresholdDisplay, tierTone, type AchievementMetric, type BadgeView } from "@/lib/achievements";

const icons = { CalendarCheck, ClipboardCheck, Dumbbell, Flame, Footprints, ListTodo, Route, Salad, Trophy, Weight } as const;

const tones = {
  bronze: "border-[#b07a4a]/60 bg-[#b07a4a]/15 text-[#b9804f]",
  silver: "border-fg-2 bg-fg-2/20 text-fg",
  gold: "border-gold/70 bg-gold/20 text-gold",
} as const;

/** Name eines Abzeichens, z. B. „25 Trainings“, „Erstes Training“ oder „50 t bewegt“. */
export function badgeName(t: TranslateFn, locale: Locale, metric: AchievementMetric, threshold: number): string {
  const d = thresholdDisplay(metric, threshold);
  const count = `${formatNumber(d.value, locale, 0)}${d.unit ? ` ${d.unit}` : ""}`;
  const key = threshold === 1 ? "first" : "badge";
  return t(`achievements.metrics.${metric}.${key}` as MessageKey, { count });
}

/** Wert einer Kennzahl in Anzeigeform (Volumen in t, Strecke in km). */
export function metricValue(locale: Locale, metric: AchievementMetric, value: number): string {
  if (metric === "volume_kg") return value >= 1000 ? `${formatNumber(value / 1000, locale, 1)} t` : `${formatNumber(value, locale, 0)} kg`;
  if (metric === "activity_km") return `${formatNumber(value, locale, 1)} km`;
  return formatNumber(value, locale, 0);
}

/** Rundes Abzeichen-Symbol; gesperrte Stufen grau mit Schloss. */
export function BadgeIcon({ metric, badge, size = "md" }: { metric: AchievementMetric; badge: Pick<BadgeView, "tier" | "unlockedAt">; size?: "sm" | "md" | "lg" }) {
  const Icon = icons[METRIC_ICON[metric] as keyof typeof icons] ?? Trophy;
  const dim = size === "lg" ? "size-16" : size === "sm" ? "size-9" : "size-12";
  const iconDim = size === "lg" ? "size-8" : size === "sm" ? "size-4" : "size-6";
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full border-2", dim,
      badge.unlockedAt ? tones[tierTone(badge.tier)] : "border-line bg-bg-2 text-fg-3")} aria-hidden>
      {badge.unlockedAt ? <Icon className={iconDim} /> : <Lock className={cn(iconDim, "opacity-60")} />}
    </span>
  );
}
