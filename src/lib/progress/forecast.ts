/**
 * Fortschritts-Prognose: Wann wird ein Ziel bei gleichem Tempo erreicht?
 * Regelbasiert (lineare Regression über die jüngsten Messwerte), keine KI.
 * Reine Funktionen, getestet in forecast.test.ts.
 */
import type { Point } from "./series";

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => toIso(toMs(iso) + Math.round(days) * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);

/** Kennzahlen, für die eine Prognose sinnvoll ist (Körperwerte und eigene Messwerte). */
const FORECAST_METRICS = new Set(["weight", "body_fat", "chest", "waist", "hip", "arm", "thigh", "calf"]);
export const isForecastMetric = (key: string) => FORECAST_METRICS.has(key) || key.startsWith("c_");

/** Ausgewertete Zeitfenster (Tage), das kürzeste mit genug Messungen gewinnt. */
const WINDOWS = [28, 42, 56, 84];
const MIN_POINTS = 4;
const MIN_SPAN_DAYS = 10;
/** Älter als das: kein aktuelles Tempo bekannt. */
const STALE_DAYS = 21;
/** Prognosen jenseits von zwei Jahren sind nicht belastbar. */
export const MAX_DAYS = 730;
/** Toleranz für „im Plan“ rund um das Zieldatum. */
const ON_TRACK_DAYS = 7;

export type ForecastStatus =
  | "reached" // Zielwert bereits erreicht
  | "onTrack" // Prognose ±7 Tage um das Zieldatum
  | "ahead" // früher als das Zieldatum
  | "behind" // später als das Zieldatum (oder Zieldatum verstrichen)
  | "projected" // kein Zieldatum, Prognose vorhanden
  | "tooFar" // Tempo reicht, aber mehr als zwei Jahre
  | "flat" // kaum Veränderung
  | "wrongDirection" // Trend läuft vom Ziel weg
  | "notEnoughData";

/** Farbe des Status-Abzeichens */
export const FORECAST_TONE: Record<ForecastStatus, "success" | "gold" | "warning" | "neutral"> = {
  reached: "success", onTrack: "success", ahead: "success", behind: "warning", projected: "gold", tooFar: "neutral", flat: "neutral", wrongDirection: "warning", notEnoughData: "neutral",
};

export interface ForecastGoal { start_value: number | null; target_value: number; start_date: string; target_date: string | null }

export interface Forecast {
  status: ForecastStatus;
  /** +1: Wert soll steigen, −1: Wert soll sinken */
  direction: 1 | -1;
  target: number;
  /** Trendwert heute (geglättet) bzw. letzter Messwert */
  current: number | null;
  /** Veränderung pro Woche laut Trend (vorzeichenbehaftet) */
  ratePerWeek: number | null;
  /** voraussichtliches Datum, an dem das Ziel erreicht wird */
  eta: string | null;
  /** nötiges Tempo pro Woche bis zum Zieldatum (vorzeichenbehaftet), falls das Zieldatum in der Zukunft liegt */
  requiredPerWeek: number | null;
  /** ausgewertete Messwerte */
  window: Point[];
  /** Messwerte der letzten 8 Wochen (für die Kurve) */
  recent: Point[];
  /** Trendlinie über das ausgewertete Fenster bis heute */
  trend: Point[];
}

export function linearFit(points: Point[], origin: string): { slope: number; intercept: number } {
  const xs = points.map((p) => daysBetween(origin, p.date));
  const n = points.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = points.reduce((s, p) => s + p.value, 0) / n;
  let sxy = 0;
  let sxx = 0;
  points.forEach((p, i) => { sxy += (xs[i] - mx) * (p.value - my); sxx += (xs[i] - mx) ** 2; });
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

/** Tage bis zum Ziel bei gegebenem Tempo pro Woche (null, wenn das Tempo nicht zum Ziel führt). */
export function daysToReach(current: number, target: number, perWeek: number): number | null {
  const gap = target - current;
  if (gap === 0) return 0;
  if (perWeek === 0 || Math.sign(perWeek) !== Math.sign(gap)) return null;
  return Math.ceil((gap / perWeek) * 7 - 1e-6);
}

/** Gerade Prognoselinie von heute bis zum Ziel (für Kurve und Was-wäre-wenn). */
export function projection(current: number, target: number, perWeek: number, today: string): Point[] {
  const days = daysToReach(current, target, perWeek);
  if (days === null) return [{ date: today, value: current }];
  const capped = Math.min(days, MAX_DAYS);
  const end = days <= MAX_DAYS ? target : current + (perWeek / 7) * capped;
  return [{ date: today, value: current }, { date: addDays(today, capped), value: end }];
}

export function forecastGoal(goal: ForecastGoal, points: Point[], today: string): Forecast {
  const sorted = [...points].filter((p) => p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const startRef = goal.start_value ?? sorted.find((p) => p.date >= goal.start_date)?.value ?? sorted[0]?.value ?? goal.target_value;
  const last = sorted[sorted.length - 1];
  // Richtung aus Start → Ziel; ohne Start aus dem letzten Messwert
  const dirBase = startRef !== goal.target_value ? startRef : (last?.value ?? startRef);
  const direction: 1 | -1 = goal.target_value >= dirBase ? 1 : -1;
  const base: Forecast = { status: "notEnoughData", direction, target: goal.target_value, current: last?.value ?? null, ratePerWeek: null, eta: null, requiredPerWeek: null, window: [], trend: [],
    recent: sorted.filter((p) => p.date > addDays(today, -56)) };
  if (!last) return base;

  const beyond = (v: number) => direction * (v - goal.target_value) >= 0;
  if (beyond(last.value)) return { ...base, status: "reached", current: last.value, eta: last.date };
  if (daysBetween(last.date, today) > STALE_DAYS) return base;

  const window = WINDOWS.map((w) => sorted.filter((p) => p.date > addDays(today, -w)))
    .find((ps) => ps.length >= MIN_POINTS && daysBetween(ps[0].date, ps[ps.length - 1].date) >= MIN_SPAN_DAYS);
  const required = (cur: number) => goal.target_date && goal.target_date > today ? ((goal.target_value - cur) / daysBetween(today, goal.target_date)) * 7 : null;
  if (!window) return { ...base, requiredPerWeek: required(last.value) };

  const { slope, intercept } = linearFit(window, today);
  const current = intercept; // Trendwert heute
  const perWeek = slope * 7;
  const trend = [{ date: window[0].date, value: intercept + slope * daysBetween(today, window[0].date) }, { date: today, value: current }];
  const out: Forecast = { ...base, current, ratePerWeek: perWeek, requiredPerWeek: required(current), window, trend };
  // Trend bereits jenseits des Ziels (z. B. einzelne Ausreißer): als erreicht werten, wenn auch die letzte Messung nah dran ist
  if (beyond(current)) return { ...out, status: "reached", eta: today };

  const gap = goal.target_value - current;
  const days = daysToReach(current, goal.target_value, perWeek);
  if (days === null) {
    // Kaum Bewegung: in einem Jahr weniger als ein Viertel des Abstands
    return { ...out, status: Math.abs(perWeek) * 52 < Math.abs(gap) * 0.25 ? "flat" : "wrongDirection" };
  }
  if (days > MAX_DAYS) return { ...out, status: "tooFar" };
  const eta = addDays(today, days);
  if (!goal.target_date) return { ...out, status: "projected", eta };
  if (goal.target_date <= today) return { ...out, status: "behind", eta };
  const diff = daysBetween(goal.target_date, eta);
  return { ...out, eta, status: diff < -ON_TRACK_DAYS ? "ahead" : diff <= ON_TRACK_DAYS ? "onTrack" : "behind" };
}

/** Sinnvolle Spanne für den Was-wäre-wenn-Regler (Betrag pro Woche). */
export function sliderRange(f: Pick<Forecast, "current" | "target" | "ratePerWeek" | "requiredPerWeek">, decimals: number): { min: number; max: number; step: number; initial: number } {
  const gap = Math.abs(f.target - (f.current ?? f.target));
  const dir = Math.sign(f.target - (f.current ?? f.target)) || 1;
  const trend = f.ratePerWeek !== null && Math.sign(f.ratePerWeek) === dir ? Math.abs(f.ratePerWeek) : 0;
  const req = f.requiredPerWeek !== null && Math.sign(f.requiredPerWeek) === dir ? Math.abs(f.requiredPerWeek) : 0;
  const raw = Math.max(trend * 2, req * 1.5, gap / 12, 10 ** -Math.max(decimals, 1));
  const step = niceStep(raw / 40);
  const max = Math.ceil(raw / step) * step;
  const round = (v: number) => Math.min(max, Math.max(step, Math.round(v / step) * step));
  return { min: step, max, step, initial: round(trend || req || max / 4) };
}

function niceStep(v: number): number {
  const mag = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= v) ?? v);
}

/** Mehr als 1 % des Körpergewichts pro Woche gilt als sehr ehrgeizig (Hinweis, keine Bewertung). */
export function isAggressiveWeightRate(metric: string, current: number | null, perWeek: number): boolean {
  return metric === "weight" && current !== null && current > 0 && Math.abs(perWeek) > current * 0.01;
}
