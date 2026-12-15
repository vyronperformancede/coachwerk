/**
 * Jahresrückblick („Dein Jahr“): Auswahl, Jahr und Darstellung der Kennzahlen (reine Funktionen, getestet).
 * Datenschutz wie bei der Fortschrittskarte: nichts ist vorausgewählt, nur ausdrücklich gewählte Werte
 * erscheinen; keine Körpergewichts- oder Gesundheitswerte.
 */
import { z } from "zod";

export const YEAR_STATS = [
  "workouts", "training_hours", "volume_kg", "records", "week_streak", "active_days",
  "habit_checks", "activities", "activity_km", "nutrition_days", "checkins", "badges", "top_exercise",
] as const;
export type YearStat = (typeof YEAR_STATS)[number];
export const MAX_YEAR_STATS = 6;

export interface YearValue { value: number; label: string | null }
export type YearValues = Record<YearStat, YearValue | null>;

/**
 * Welche Jahre angeboten werden: das laufende Jahr und das Vorjahr.
 * Vorauswahl: bis Ende Januar das Vorjahr (Rückblick nach Silvester), sonst das laufende Jahr.
 */
export function yearOptions(today: string): { years: number[]; defaultYear: number } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return { years: [year, year - 1], defaultYear: month === 1 ? year - 1 : year };
}

export function pickYear(raw: unknown, today: string): number {
  const { years, defaultYear } = yearOptions(today);
  const n = Number(raw);
  return years.includes(n) ? n : defaultYear;
}

/** Ob der Hinweis auf den Jahresrückblick gezeigt wird (1. Dezember bis 31. Januar). */
export function isReviewSeason(today: string): boolean {
  const month = Number(today.slice(5, 7));
  return month === 12 || month === 1;
}

export function parseYearStats(raw: string | undefined): YearStat[] {
  const picked = (raw ?? "").slice(0, 200).split(",").filter((x): x is YearStat => (YEAR_STATS as readonly string[]).includes(x));
  return [...new Set(picked)].slice(0, MAX_YEAR_STATS);
}

export const yearQuerySchema = z.object({
  format: z.enum(["story", "square"]).catch("story"),
  year: z.string().optional(),
  s: z.string().optional().transform(parseYearStats),
  name: z.string().optional().transform((v) => v === "1"),
  link: z.string().optional().transform((v) => v === "1"),
});
export type YearQuery = z.infer<typeof yearQuerySchema>;

/** Zeilen der Datenbankfunktion in Werte umwandeln; 0 bzw. fehlende Werte werden nicht angeboten. */
export function toYearValues(rows: { metric: string; value: number | string; label: string | null }[]): YearValues {
  const out = Object.fromEntries(YEAR_STATS.map((k) => [k, null])) as YearValues;
  for (const r of rows) {
    if (!(YEAR_STATS as readonly string[]).includes(r.metric)) continue;
    const value = Number(r.value);
    if (!Number.isFinite(value) || value <= 0) continue;
    const key = r.metric as YearStat;
    if (key === "top_exercise" && !r.label) continue;
    if (key === "week_streak" && value < 2) continue;
    out[key] = { value, label: r.label };
  }
  return out;
}

/** Bewegtes Gewicht: ab 1.000 kg in Tonnen mit einer Nachkommastelle. */
export function volumeParts(kg: number, unitSystem: "metric" | "imperial"): { value: number; unit: "kg" | "t" | "lb" } {
  if (unitSystem === "imperial") return { value: Math.round(kg * 2.20462), unit: "lb" };
  return kg >= 1000 ? { value: Math.round(kg / 100) / 10, unit: "t" } : { value: Math.round(kg), unit: "kg" };
}

/** Strecke in km oder Meilen (ganze Zahl). */
export function distanceParts(km: number, unitSystem: "metric" | "imperial"): { value: number; unit: "km" | "mi" } {
  return unitSystem === "imperial" ? { value: Math.round(km * 0.621371), unit: "mi" } : { value: Math.round(km), unit: "km" };
}

/**
 * Anzeige einer Kennzahl: großer Wert (Zahl oder Übungsname) und Einheit bzw. Zusatz.
 * `unitText` übersetzt Einheiten (z. B. „t“, „km“) bzw. den Satz-Zusatz der Lieblingsübung.
 */
export function yearDisplay(
  key: YearStat, v: YearValue, unitSystem: "metric" | "imperial",
  fmt: (n: number, digits?: number) => string,
): { big: string; unit: "kg" | "t" | "lb" | "km" | "mi" | "sets" | null; count: number } {
  if (key === "top_exercise") return { big: v.label ?? "", unit: "sets", count: v.value };
  if (key === "volume_kg") {
    const p = volumeParts(v.value, unitSystem);
    return { big: fmt(p.value, p.unit === "t" ? 1 : 0), unit: p.unit, count: p.value };
  }
  if (key === "activity_km") {
    const p = distanceParts(v.value, unitSystem);
    return { big: fmt(p.value), unit: p.unit, count: p.value };
  }
  return { big: fmt(v.value), unit: null, count: v.value };
}
