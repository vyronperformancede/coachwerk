/** Zeiträume für Berichte (rein, getestet in reporting.test.ts). */
export const PERIOD_PRESETS = ["7", "30", "90", "365", "monat", "vormonat", "jahr", "individuell"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export interface Period { preset: PeriodPreset; from: string; to: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const valid = (iso?: string | null): iso is string => !!iso && ISO.test(iso) && !Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) && new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso;

/**
 * Löst Voreinstellung bzw. individuellen Zeitraum auf. `today` ist das heutige Datum in der Org-Zeitzone.
 * Ungültige Angaben fallen auf `fallback` zurück; Zeiträume sind auf `maxDays` begrenzt.
 */
export function resolvePeriod(preset: string | undefined, from: string | undefined, to: string | undefined, today: string, fallback: PeriodPreset = "30", maxDays = 1100): Period {
  const p = (PERIOD_PRESETS as readonly string[]).includes(preset ?? "") ? (preset as PeriodPreset) : fallback;
  const month = today.slice(0, 7);
  switch (p) {
    case "7": case "30": case "90": case "365":
      return { preset: p, from: shift(today, -(Number(p) - 1)), to: today };
    case "monat":
      return { preset: p, from: `${month}-01`, to: today };
    case "vormonat": {
      const end = shift(`${month}-01`, -1);
      return { preset: p, from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "jahr":
      return { preset: p, from: `${today.slice(0, 4)}-01-01`, to: today };
    case "individuell": {
      if (!valid(from) || !valid(to) || to < from) return resolvePeriod(fallback, undefined, undefined, today, fallback, maxDays);
      const end = to > today ? today : to;
      const start = from > end ? end : from;
      const days = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
      return { preset: p, from: days > maxDays ? shift(end, -maxDays) : start, to: end };
    }
  }
}

/** Prozentwert hübsch formatieren (null → „–“). */
export const pct = (v: number | null | undefined, locale: string) =>
  v == null ? "–" : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v)} %`;
