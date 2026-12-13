/** Tägliche Ein-Tipp-Abfrage: Stimmung, Energie, Schlaf je 1–5 (reine Daten/Funktionen, getestet). */
export const DAILY_KINDS = ["mood", "energy", "sleep"] as const;
export type DailyKind = (typeof DAILY_KINDS)[number];
export const DAILY_LEVELS = [1, 2, 3, 4, 5] as const;
export type DailyValues = Record<DailyKind, number | null>;

export interface DailyRow { log_date: string; mood: number | null; energy: number | null; sleep: number | null }

/** Letzte n Tage bis einschließlich heute (ISO-Daten, ältester zuerst). */
export function lastDays(today: string, n: number): string[] {
  const out: string[] = [];
  const base = new Date(`${today}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base); d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Durchschnitt je Wert (eine Nachkommastelle), null ohne Einträge. */
export function averages(rows: DailyRow[]): DailyValues {
  const out = { mood: null, energy: null, sleep: null } as DailyValues;
  for (const k of DAILY_KINDS) {
    const vals = rows.map((r) => r[k]).filter((v): v is number => typeof v === "number");
    out[k] = vals.length ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10 : null;
  }
  return out;
}

/** Hinweis für den Coach: an mindestens 3 der letzten 4 erfassten Tage ein Wert ≤ 2 (z. B. Stimmung dauerhaft schlecht). */
export function lowStreak(rows: DailyRow[], kind: DailyKind): boolean {
  const recent = [...rows].sort((a, b) => b.log_date.localeCompare(a.log_date)).filter((r) => r[kind] != null).slice(0, 4);
  return recent.length >= 3 && recent.filter((r) => (r[kind] as number) <= 2).length >= 3;
}
