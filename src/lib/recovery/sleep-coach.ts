import { addDays, type RecoveryLog } from "@/lib/recovery/score";

/** Richtwert für Erwachsene, die trainieren: 7,5 Stunden pro Nacht. */
export const SLEEP_TARGET_MIN = 450;

export type SleepTip = "debt" | "short" | "irregular" | "improving" | "good" | "noData";

export interface SleepCoach {
  nights: number;
  avg7: number | null;
  avgPrev7: number | null;
  /** Summe der fehlenden Minuten gegenüber dem Richtwert in den letzten 7 Nächten */
  debt: number;
  shortNights: number;
  /** Standardabweichung der Schlafdauer in Minuten (Regelmäßigkeit) */
  spread: number | null;
  tips: SleepTip[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Schlaf-Coach aus den Schlafwerten der Erholungsampel (Apple Health / Watch oder eigene Eingabe). Regelbasiert, keine KI. */
export function sleepCoach(logs: RecoveryLog[], today: string): SleepCoach {
  const byDay = new Map(logs.filter((l) => l.sleep_minutes != null).map((l) => [l.log_date, l.sleep_minutes as number]));
  const week = [...Array(7)].map((_, i) => byDay.get(addDays(today, -i))).filter((v): v is number => v != null);
  const prev = [...Array(7)].map((_, i) => byDay.get(addDays(today, -7 - i))).filter((v): v is number => v != null);
  const avg7 = mean(week), avgPrev7 = mean(prev);
  const debt = week.reduce((s, v) => s + Math.max(0, SLEEP_TARGET_MIN - v), 0);
  const shortNights = week.filter((v) => v < 360).length;
  const spread = week.length >= 3 ? Math.sqrt(week.reduce((s, v) => s + (v - avg7!) ** 2, 0) / week.length) : null;
  const tips: SleepTip[] = [];
  if (week.length < 3) tips.push("noData");
  else {
    if (debt >= 240) tips.push("debt");
    if (shortNights >= 2) tips.push("short");
    if (spread != null && spread >= 60) tips.push("irregular");
    if (avgPrev7 != null && avg7! - avgPrev7 >= 20) tips.push("improving");
    if (!tips.length) tips.push("good");
  }
  return {
    nights: week.length, avg7: avg7 == null ? null : Math.round(avg7), avgPrev7: avgPrev7 == null ? null : Math.round(avgPrev7),
    debt: Math.round(debt), shortNights, spread: spread == null ? null : Math.round(spread), tips,
  };
}
