/**
 * Teilbare Fortschrittskarten: Auswahl, Zeiträume und Kennzahlen (reine Funktionen, getestet).
 * Datenschutz: Es werden nur Kennzahlen gezeigt, die die Person ausdrücklich auswählt.
 * Gewicht nur als Veränderung (nie als absoluter Wert), keine Gesundheitsdaten wie
 * Laborwerte, Körperfett, Zyklus oder Fotos.
 */
import { z } from "zod";
import { addDays, weekStart } from "@/lib/habits";

export const SHARE_STATS = ["weight", "workouts", "weekStreak", "habits", "activities"] as const;
export type ShareStat = (typeof SHARE_STATS)[number];
export const SHARE_PERIODS = ["4", "8", "12", "26", "52"] as const;
export type SharePeriod = (typeof SHARE_PERIODS)[number];
export const SHARE_FORMATS = { story: { width: 1080, height: 1920 }, square: { width: 1080, height: 1080 } } as const;
export type ShareFormat = keyof typeof SHARE_FORMATS;
/** Höchstens so viele Kennzahlen auf einer Karte */
export const MAX_SHARE_STATS = 3;

/** Auswahl aus der URL (Bild-Route). Unbekanntes wird verworfen, nichts ist standardmäßig gewählt. */
export const shareQuerySchema = z.object({
  format: z.enum(["story", "square"]).catch("story"),
  period: z.enum(SHARE_PERIODS).catch("8"),
  s: z.string().optional().transform((v) => {
    const picked = (v ?? "").slice(0, 100).split(",").filter((x): x is ShareStat => (SHARE_STATS as readonly string[]).includes(x));
    return [...new Set(picked)].slice(0, MAX_SHARE_STATS);
  }),
  name: z.string().optional().transform((v) => v === "1"),
  link: z.string().optional().transform((v) => v === "1"),
});
export type ShareQuery = z.infer<typeof shareQuerySchema>;

export function parseShareQuery(params: URLSearchParams): ShareQuery {
  return shareQuerySchema.parse(Object.fromEntries(params));
}

/** Beginn des Zeitraums (inklusive) für „letzte N Wochen“ bis heute. */
export function periodStart(today: string, period: SharePeriod): string {
  return addDays(today, -Number(period) * 7 + 1);
}

/**
 * Gewichtsveränderung im Zeitraum: letzter Wert minus Ausgangswert.
 * Ausgangswert = letzter Wert vor bzw. am Zeitraumbeginn, sonst erster Wert im Zeitraum.
 * Mindestens zwei Messungen an verschiedenen Tagen nötig.
 */
export function weightChange(points: { date: string; value: number }[], start: string, today: string): number | null {
  const sorted = points.filter((p) => p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return null;
  const before = sorted.filter((p) => p.date <= start);
  const base = before.length ? before[before.length - 1] : sorted.find((p) => p.date >= start);
  const last = sorted[sorted.length - 1];
  if (!base || base.date === last.date || last.date < start) return null;
  return Math.round((last.value - base.value) * 10) / 10;
}

/**
 * Trainingswochen in Folge: Wochen (Mo–So) mit mindestens einem abgeschlossenen Training,
 * rückwärts ab der aktuellen Woche. Die laufende Woche ohne Training unterbricht die Serie nicht.
 */
export function weekStreak(workoutDates: string[], today: string): number {
  const weeks = new Set(workoutDates.map((d) => weekStart(d)));
  let cursor = weekStart(today);
  if (!weeks.has(cursor)) cursor = addDays(cursor, -7);
  let count = 0;
  while (weeks.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -7);
  }
  return count;
}

/** Text der Gewichtsveränderung mit Vorzeichen (echtes Minuszeichen), z. B. „−5,2 kg“. */
export function formatSigned(value: number, unit: string, locale: string): string {
  const abs = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: Number.isInteger(value) ? 0 : 1 }).format(Math.abs(value));
  const sign = value < 0 ? "−" : value > 0 ? "+" : "±";
  return `${sign}${abs} ${unit}`;
}

/** Ziel-URL ohne Protokoll für die Anzeige auf der Karte. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
