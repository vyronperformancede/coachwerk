/**
 * Bereitet Apple-Health-Proben (aus der nativen App, Plugin „Health“) zu Tageswerten für die
 * Erholungsampel auf. Rein funktional, damit testbar; `dayOf` liefert den lokalen Kalendertag.
 */
export type HealthSampleLike = {
  value: number;
  startDate: string;
  endDate: string;
  sourceId?: string;
  sourceName?: string;
  sleepState?: string;
};

export type RecoveryDay = { date: string; sleep: number | null; restingHr: number | null; hrv: number | null };

const ASLEEP = new Set(["asleep", "rem", "deep", "light"]);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Lokaler Kalendertag (JJJJ-MM-TT) eines ISO-Zeitpunkts in der Zeitzone des Geräts. */
export const localDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");

/**
 * Schlaf: Minuten „schlafend“ (inkl. Phasen) pro Nacht, der Nacht zugeordnet über den Tag des Aufwachens.
 * Mehrere Quellen (Uhr + iPhone) zeichnen dieselbe Nacht doppelt auf – es zählt die Quelle mit dem höchsten Wert,
 * nicht die Summe. Ruhepuls und HRV: Median pro Tag.
 */
export function aggregateRecoveryDays(
  input: { sleep: HealthSampleLike[]; restingHr: HealthSampleLike[]; hrv: HealthSampleLike[] },
  dayOf: (iso: string) => string = localDay,
): RecoveryDay[] {
  const sleepBySource = new Map<string, Map<string, number>>();
  for (const s of input.sleep) {
    if (!s.sleepState || !ASLEEP.has(s.sleepState)) continue;
    const mins = (Date.parse(s.endDate) - Date.parse(s.startDate)) / 60_000;
    if (!Number.isFinite(mins) || mins <= 0) continue;
    const day = dayOf(s.endDate);
    const src = s.sourceId ?? s.sourceName ?? "?";
    const m = sleepBySource.get(day) ?? new Map<string, number>();
    m.set(src, (m.get(src) ?? 0) + mins);
    sleepBySource.set(day, m);
  }
  const perDay = (samples: HealthSampleLike[]) => {
    const m = new Map<string, number[]>();
    for (const s of samples) {
      if (!Number.isFinite(s.value)) continue;
      const day = dayOf(s.startDate);
      m.set(day, [...(m.get(day) ?? []), s.value]);
    }
    return m;
  };
  const rhr = perDay(input.restingHr);
  const hrv = perDay(input.hrv);
  const days = new Set([...sleepBySource.keys(), ...rhr.keys(), ...hrv.keys()]);
  const inRange = (v: number | null, min: number, max: number) => (v != null && v >= min && v <= max ? Math.round(v) : null);
  return [...days].sort().map((date) => ({
    date,
    sleep: inRange(sleepBySource.has(date) ? Math.max(...sleepBySource.get(date)!.values()) : null, 0, 1080),
    restingHr: inRange(median(rhr.get(date) ?? []), 25, 140),
    hrv: inRange(median(hrv.get(date) ?? []), 5, 300),
  })).filter((d) => d.sleep != null || d.restingHr != null || d.hrv != null);
}
