/* N14: Check-in-Vorschau – eigene Wochenbilanz in Zahlen (letzte 7 Tage). */
import type { DayData, WeighIn } from "./patterns";

export interface WeekSummary {
  trainings: number;
  loggedDays: number;
  avgKcal: number | null;
  avgProtein: number | null;
  /** Gewichtsveränderung: letzte Wiegung der 7 Tage minus letzte Wiegung davor */
  weightChange: number | null;
  avgSleep: number | null;
  avgMood: number | null;
  avgEnergy: number | null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round = (n: number | null, d = 0) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

/** `days` = Tage bis heute (aufsteigend); ausgewertet werden die letzten 7. */
export function weekSummary(days: DayData[], weighIns: WeighIn[]): WeekSummary {
  const week = days.slice(-7);
  const from = week[0]?.date ?? "";
  const logged = week.filter((d) => d.kcal != null);
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  const inWeek = sorted.filter((w) => w.date >= from);
  const before = sorted.filter((w) => w.date < from);
  const weightChange = inWeek.length && before.length ? round(inWeek.at(-1)!.kg - before.at(-1)!.kg, 1) : null;
  return {
    trainings: week.filter((d) => d.trained).length,
    loggedDays: logged.length,
    avgKcal: logged.length ? Math.round(avg(logged.map((d) => d.kcal!))! / 10) * 10 : null,
    avgProtein: round(avg(logged.filter((d) => d.protein != null).map((d) => d.protein!))),
    weightChange,
    avgSleep: round(avg(week.map((d) => d.sleep).filter((x): x is number => x != null)), 1),
    avgMood: round(avg(week.map((d) => d.mood).filter((x): x is number => x != null)), 1),
    avgEnergy: round(avg(week.map((d) => d.energy).filter((x): x is number => x != null)), 1),
  };
}
