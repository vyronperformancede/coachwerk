/**
 * Kundenvergleich (Runde 3): 2–4 Kunden nebeneinander. Reine Rechenfunktionen, Daten kommen aus
 * client_churn_signals (RLS) und den Gewichtsmessungen.
 */

export const COMPARE_MAX = 4;
export const COMPARE_METRICS = ["weeks", "workouts14", "nutrition14", "checkinRate", "mood7", "weight", "risk"] as const;
export type CompareMetric = (typeof COMPARE_METRICS)[number];

export interface CompareInput {
  id: string;
  coachingStart: string | null;
  createdAt: string;
  workouts14: number;
  nutrition14: number;
  checkinsDue28: number;
  checkinsMissed28: number;
  mood7: number | null;
  weights: { day: string; kg: number }[];
  riskScore: number;
}
export interface CompareRow { id: string; values: Record<CompareMetric, number | null> }

const DAY = 86_400_000;

/** Gewichtsänderung über den Zeitraum (letzter minus erster Wert), null bei weniger als 2 Messungen. */
export function weightChange(weights: { day: string; kg: number }[]): number | null {
  if (weights.length < 2) return null;
  const s = [...weights].sort((a, b) => a.day.localeCompare(b.day));
  return Math.round((s[s.length - 1].kg - s[0].kg) * 10) / 10;
}

export function compareRows(clients: CompareInput[], today: string): CompareRow[] {
  return clients.map((c) => {
    const start = c.coachingStart ?? c.createdAt.slice(0, 10);
    const weeks = Math.max(0, Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / (7 * DAY)));
    return {
      id: c.id,
      values: {
        weeks,
        workouts14: c.workouts14,
        nutrition14: c.nutrition14,
        checkinRate: c.checkinsDue28 > 0 ? Math.round(((c.checkinsDue28 - c.checkinsMissed28) / c.checkinsDue28) * 100) : null,
        mood7: c.mood7 == null ? null : Math.round(c.mood7 * 10) / 10,
        weight: weightChange(c.weights),
        risk: c.riskScore,
      },
    };
  });
}

/**
 * Bester Wert je Kennzahl (für die Hervorhebung). Beim Gewicht gibt es kein „besser“ ohne Ziel,
 * ebenso bei der Coaching-Dauer: dort keine Hervorhebung. Gleichstand oder nur ein Wert: keine Hervorhebung.
 */
export function bestOf(rows: CompareRow[], metric: CompareMetric): string | null {
  if (metric === "weight" || metric === "weeks") return null;
  const vals = rows.filter((r) => r.values[metric] != null).map((r) => ({ id: r.id, v: r.values[metric] as number }));
  if (vals.length < 2) return null;
  const lower = metric === "risk";
  const best = vals.reduce((b, x) => (lower ? x.v < b.v : x.v > b.v) ? x : b);
  return vals.filter((x) => x.v === best.v).length > 1 ? null : best.id;
}

/** IDs aus der Adresse (?ids=a,b oder ?ids=a&ids=b): eindeutig, gültige UUIDs, höchstens 4. */
export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).flatMap((x) => x.split(","));
  return [...new Set(list.map((x) => x.trim()).filter((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)))].slice(0, COMPARE_MAX);
}
