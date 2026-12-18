/* -------------------------------------------------------------------------
 * Alltag (Runde 2, ohne KI und ohne laufende Kosten):
 * - Schlaf- & Stress-Coach: Auswertung der eigenen Schlafdaten + Atemübungen
 * - Bewegungs-Snacks (M10): kurze Übungen im Takt während der Arbeitszeit
 * - Selbstversuch (M1): eine Änderung gegen die Tage davor vergleichen
 * Keine medizinischen Aussagen.
 * ----------------------------------------------------------------------- */
import type { DayData, WeighIn } from "@/lib/insights/patterns";

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------- Schlaf
export type SleepTip = "short" | "good" | "lowQuality" | "trainHelps" | "lowEnergy" | "irregular";
export interface SleepSummary { nights: number; avgMin: number | null; avgQuality: number | null; spreadMin: number | null; tips: SleepTip[] }

/** Letzte 14 Tage: Dauer (Minuten), Qualität (1–5), Schwankung und Hinweise aus den eigenen Daten. */
export function sleepSummary(days: DayData[]): SleepSummary {
  const last = days.slice(-14);
  const mins = last.map((d) => d.sleepMin).filter((x): x is number => x != null && x > 0);
  const qual = last.map((d) => d.sleep).filter((x): x is number => x != null);
  const avgMin = avg(mins);
  const avgQuality = avg(qual);
  const spreadMin = mins.length >= 4 ? Math.max(...mins) - Math.min(...mins) : null;
  const tips: SleepTip[] = [];
  if (avgMin != null) tips.push(avgMin < 420 ? "short" : "good");
  if (spreadMin != null && spreadMin >= 150) tips.push("irregular");
  if (avgQuality != null && avgQuality <= 2.5) tips.push("lowQuality");
  // Schlafqualität in der Nacht nach einem Trainingstag gegen Ruhetage (eigene Daten, 60 Tage)
  const after = (trained: boolean) => avg(days.slice(1).filter((d, i) => days[i].trained === trained && d.sleep != null).map((d) => d.sleep!));
  const withT = after(true), without = after(false);
  const nT = days.slice(1).filter((d, i) => days[i].trained && d.sleep != null).length;
  const nR = days.slice(1).filter((d, i) => !days[i].trained && d.sleep != null).length;
  if (withT != null && without != null && nT >= 4 && nR >= 4 && withT - without >= 0.4) tips.push("trainHelps");
  // Energie an Tagen nach kurzer Nacht
  const shortE = avg(days.filter((d) => d.sleepMin != null && d.sleepMin < 390 && d.energy != null).map((d) => d.energy!));
  const longE = avg(days.filter((d) => d.sleepMin != null && d.sleepMin >= 420 && d.energy != null).map((d) => d.energy!));
  if (shortE != null && longE != null && longE - shortE >= 0.5) tips.push("lowEnergy");
  return { nights: Math.max(mins.length, qual.length), avgMin: avgMin == null ? null : Math.round(avgMin), avgQuality: avgQuality == null ? null : round1(avgQuality), spreadMin, tips };
}

export const BREATHING = {
  box: [{ phase: "in", s: 4 }, { phase: "hold", s: 4 }, { phase: "out", s: 4 }, { phase: "hold", s: 4 }],
  relax: [{ phase: "in", s: 4 }, { phase: "hold", s: 7 }, { phase: "out", s: 8 }],
  sigh: [{ phase: "in", s: 2 }, { phase: "in2", s: 1 }, { phase: "out", s: 6 }],
} as const;
export type BreathingKey = keyof typeof BREATHING;
export const BREATHING_ROUNDS: Record<BreathingKey, number> = { box: 6, relax: 4, sigh: 5 };

// ---------------------------------------------------------------- Bewegungs-Snacks
export const SNACKS = [
  { key: "chairSquats", s: 60 }, { key: "wallPush", s: 45 }, { key: "calfRaises", s: 45 }, { key: "neck", s: 45 },
  { key: "hipOpener", s: 60 }, { key: "stairs", s: 120 }, { key: "walk", s: 120 }, { key: "chestOpener", s: 45 },
] as const;
export type SnackKey = (typeof SNACKS)[number]["key"];

/** Zwei Übungen für einen Takt: wechselt je Tag und Uhrzeit, damit nicht immer dasselbe kommt. */
export function snacksFor(date: string, slot: number): SnackKey[] {
  const seed = Number(date.replaceAll("-", "")) + slot * 7;
  const a = seed % SNACKS.length;
  const b = (a + 3 + (slot % 2)) % SNACKS.length;
  return [SNACKS[a].key, SNACKS[b].key];
}

export interface SnackSettings { enabled: boolean; from_hour: number; to_hour: number; every_min: number; weekdays_only: boolean }

/**
 * Fälliger Takt: Index des Takts, wenn er in den letzten `windowMin` Minuten begonnen hat (der Systemjob läuft
 * alle 5–15 Minuten), sonst null. Erster Takt eine Taktlänge nach Arbeitsbeginn, keiner nach Arbeitsende.
 */
export function dueSnackSlot(s: SnackSettings, weekday: number, hour: number, minute: number, windowMin = 15): number | null {
  if (!s.enabled) return null;
  if (s.weekdays_only && (weekday === 0 || weekday === 6)) return null;
  const since = (hour - s.from_hour) * 60 + minute;
  if (since < s.every_min || hour >= s.to_hour) return null;
  if (since % s.every_min >= windowMin) return null;
  return Math.floor(since / s.every_min);
}

// ---------------------------------------------------------------- Selbstversuch
export const EXPERIMENT_METRICS = ["mood", "energy", "sleep", "sleepMin", "kcal", "protein", "volume", "waterMl", "weight"] as const;
export type ExperimentMetric = (typeof EXPERIMENT_METRICS)[number];
/** Richtung: höher ist besser (1), niedriger ist besser (-1) oder neutral (0, z. B. Kalorien und Gewicht je nach Ziel). */
export const METRIC_DIRECTION: Record<ExperimentMetric, 1 | -1 | 0> = { mood: 1, energy: 1, sleep: 1, sleepMin: 1, kcal: 0, protein: 1, volume: 1, waterMl: 1, weight: 0 };
export const EXPERIMENT_MIN_DAYS = 4;

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export interface ExperimentResult {
  base: { avg: number | null; n: number }; test: { avg: number | null; n: number };
  diff: number | null; pct: number | null; verdict: "better" | "worse" | "changed" | "same" | "tooFew" | "running";
  baseFrom: string; testEnd: string; daysDone: number;
}

/** Vergleicht die Versuchstage mit gleich vielen Tagen direkt davor. Ab 4 Werten je Seite. */
export function compareExperiment(days: DayData[], weighIns: WeighIn[], metric: ExperimentMetric, start: string, len: number, today: string): ExperimentResult {
  const baseFrom = addDays(start, -len);
  const testEnd = addDays(start, len - 1);
  const values = (from: string, to: string) => {
    if (metric === "weight") return weighIns.filter((w) => w.date >= from && w.date <= to).map((w) => w.kg);
    return days.filter((d) => d.date >= from && d.date <= to).map((d) => d[metric]).filter((x): x is number => x != null && (metric !== "volume" || x > 0));
  };
  const b = values(baseFrom, addDays(start, -1));
  const t = values(start, testEnd < today ? testEnd : today);
  const ba = avg(b), ta = avg(t);
  const daysDone = Math.max(0, Math.min(len, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86_400_000) + 1));
  const base = { avg: ba == null ? null : round1(ba), n: b.length };
  const test = { avg: ta == null ? null : round1(ta), n: t.length };
  if (b.length < EXPERIMENT_MIN_DAYS || t.length < EXPERIMENT_MIN_DAYS || ba == null || ta == null) {
    return { base, test, diff: null, pct: null, verdict: daysDone < len ? "running" : "tooFew", baseFrom, testEnd, daysDone };
  }
  const diff = round1(ta - ba);
  const pct = ba !== 0 ? Math.round(((ta - ba) / Math.abs(ba)) * 100) : null;
  const scale5 = metric === "mood" || metric === "energy" || metric === "sleep";
  const meaningful = scale5 ? Math.abs(diff) >= 0.3 : pct != null && Math.abs(pct) >= 5;
  const dir = METRIC_DIRECTION[metric];
  const verdict = daysDone < len ? "running" : !meaningful ? "same" : dir === 0 ? "changed" : Math.sign(diff) === dir ? "better" : "worse";
  return { base, test, diff, pct, verdict, baseFrom, testEnd, daysDone };
}
