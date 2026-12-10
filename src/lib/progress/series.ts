/**
 * Fortschritts-Zeitreihen: Kennzahlen-Katalog, Aggregation (Tag/Woche/Monat/Jahr),
 * gleitender Durchschnitt und Zielverlauf. Reine Funktionen, getestet.
 */
export type Granularity = "day" | "week" | "month" | "year";
export type UnitKind = "mass" | "length" | "percent" | "hours" | "count" | "ml" | "none";

export interface MetricDef {
  key: string;
  unit: UnitKind;
  /** eigene Messwerte der Organisation */
  label?: string;
  customUnit?: string | null;
  /** manuell erfassbar */
  manual: boolean;
  /** Aggregation innerhalb eines Zeitraums */
  agg: "avg" | "sum" | "last";
  decimals: number;
}

export const BUILTIN_METRICS: MetricDef[] = [
  { key: "weight", unit: "mass", manual: true, agg: "avg", decimals: 1 },
  { key: "body_fat", unit: "percent", manual: true, agg: "avg", decimals: 1 },
  { key: "height", unit: "length", manual: true, agg: "last", decimals: 1 },
  { key: "chest", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "waist", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "hip", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "arm", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "thigh", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "calf", unit: "length", manual: true, agg: "avg", decimals: 1 },
  { key: "sleep_hours", unit: "hours", manual: true, agg: "avg", decimals: 1 },
  { key: "steps", unit: "count", manual: true, agg: "avg", decimals: 0 },
  { key: "water", unit: "ml", manual: false, agg: "avg", decimals: 0 },
  { key: "training_sessions", unit: "count", manual: false, agg: "sum", decimals: 0 },
];

export interface Point { date: string; value: number }

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Beginn des Zeitraums (Woche = Montag, ISO). */
export function bucketStart(iso: string, g: Granularity): string {
  if (g === "day") return iso;
  if (g === "month") return `${iso.slice(0, 7)}-01`;
  if (g === "year") return `${iso.slice(0, 4)}-01-01`;
  const ms = toMs(iso);
  const dow = (new Date(ms).getUTCDay() + 6) % 7;
  return toIso(ms - dow * DAY);
}

export function aggregate(points: Point[], g: Granularity, agg: MetricDef["agg"]): Point[] {
  const buckets = new Map<string, number[]>();
  for (const p of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
    const k = bucketStart(p.date, g);
    const arr = buckets.get(k) ?? [];
    arr.push(p.value);
    buckets.set(k, arr);
  }
  return [...buckets.entries()].map(([date, vals]) => ({
    date,
    value: agg === "sum" ? vals.reduce((s, v) => s + v, 0) : agg === "last" ? vals[vals.length - 1] : vals.reduce((s, v) => s + v, 0) / vals.length,
  }));
}

/** Gleitender Durchschnitt über die letzten `windowDays` Kalendertage (nur vorhandene Messungen). */
export function movingAverage(points: Point[], windowDays = 7): Point[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p, i) => {
    const end = toMs(p.date);
    let sum = 0;
    let n = 0;
    for (let j = i; j >= 0 && end - toMs(sorted[j].date) < windowDays * DAY; j--) { sum += sorted[j].value; n++; }
    return { date: p.date, value: sum / n };
  });
}

export function filterRange(points: Point[], fromIso: string | null): Point[] {
  return fromIso ? points.filter((p) => p.date >= fromIso) : points;
}

export const RANGES = { "30": 30, "90": 90, "180": 180, "365": 365, all: null } as const;
export type RangeKey = keyof typeof RANGES;
export function rangeStart(today: string, range: RangeKey): string | null {
  const days = RANGES[range];
  return days === null ? null : toIso(toMs(today) - (days - 1) * DAY);
}
export function defaultGranularity(range: RangeKey): Granularity {
  return range === "30" || range === "90" ? "day" : range === "180" ? "week" : range === "365" ? "week" : "month";
}

export interface Goal { start_value: number | null; target_value: number; start_date: string; target_date: string | null }
/** Zielverlauf als Linie von Startwert (oder erstem Messwert) zum Zielwert. */
export function goalLine(goal: Goal, points: Point[]): Point[] {
  const first = [...points].sort((a, b) => a.date.localeCompare(b.date)).find((p) => p.date >= goal.start_date);
  const start = goal.start_value ?? first?.value;
  if (start === undefined) return [];
  const end = goal.target_date ?? goal.start_date;
  return goal.target_date ? [{ date: goal.start_date, value: start }, { date: end, value: goal.target_value }] : [{ date: goal.start_date, value: goal.target_value }];
}

/** Fortschritt in Prozent zwischen Start und Ziel (0–100, null wenn unbestimmt). */
export function goalProgress(goal: Goal, current: number | undefined): number | null {
  if (current === undefined || goal.start_value === null || goal.start_value === goal.target_value) return null;
  const p = ((current - goal.start_value) / (goal.target_value - goal.start_value)) * 100;
  return Math.max(0, Math.min(100, Math.round(p)));
}

// ---------------------------------------------------------------------------
// Einheiten
// ---------------------------------------------------------------------------
export type UnitSystem = "metric" | "imperial";
const LB = 0.45359237;
const IN = 2.54;
export function unitLabel(u: UnitKind, sys: UnitSystem, custom?: string | null): string {
  switch (u) {
    case "mass": return sys === "imperial" ? "lb" : "kg";
    case "length": return sys === "imperial" ? "in" : "cm";
    case "percent": return "%";
    case "hours": return "h";
    case "ml": return "ml";
    case "count": return "";
    default: return custom ?? "";
  }
}
/** gespeichert (metrisch) → Anzeige */
export function toDisplay(v: number, u: UnitKind, sys: UnitSystem): number {
  if (sys === "imperial" && u === "mass") return v / LB;
  if (sys === "imperial" && u === "length") return v / IN;
  return v;
}
/** Eingabe → gespeichert (metrisch) */
export function fromDisplay(v: number, u: UnitKind, sys: UnitSystem): number {
  if (sys === "imperial" && u === "mass") return v * LB;
  if (sys === "imperial" && u === "length") return v * IN;
  return v;
}
