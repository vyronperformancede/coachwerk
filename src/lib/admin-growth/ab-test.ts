/** A/B-Test der Startseiten-Überschrift: Auswertung mit Zwei-Stichproben-Test für Anteile (reine Logik). */
export type Variant = "a" | "b";
export interface AbRow { variant: string; views: number; clicks: number }
export interface AbSummary {
  a: { views: number; clicks: number; rate: number };
  b: { views: number; clicks: number; rate: number };
  /** Relative Änderung der Klickrate von B gegenüber A (0.12 = +12 %). */
  uplift: number | null;
  /** Zweiseitiger p-Wert; null bei zu wenig Daten. */
  pValue: number | null;
  verdict: "collecting" | "bWins" | "aWins" | "noDiff";
}

/** Mindestens so viele Aufrufe je Variante, bevor ein Ergebnis gezeigt wird. */
export const MIN_VIEWS = 200;

export const pickVariant = (rand: number): Variant => (rand < 0.5 ? "a" : "b");

/** Standardnormalverteilung (Abramowitz/Stegun 7.1.26). */
function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

export function abSummary(rows: AbRow[]): AbSummary {
  const sum = (v: Variant) => rows.filter((r) => r.variant === v).reduce((s, r) => ({ views: s.views + r.views, clicks: s.clicks + r.clicks }), { views: 0, clicks: 0 });
  const A = sum("a"), B = sum("b");
  const rate = (x: { views: number; clicks: number }) => (x.views ? x.clicks / x.views : 0);
  const a = { ...A, rate: rate(A) }, b = { ...B, rate: rate(B) };
  const uplift = a.rate > 0 ? (b.rate - a.rate) / a.rate : null;
  if (A.views < MIN_VIEWS || B.views < MIN_VIEWS) return { a, b, uplift, pValue: null, verdict: "collecting" };
  const p = (A.clicks + B.clicks) / (A.views + B.views);
  const se = Math.sqrt(p * (1 - p) * (1 / A.views + 1 / B.views));
  const z = se > 0 ? (b.rate - a.rate) / se : 0;
  const pValue = Math.round(2 * (1 - normCdf(Math.abs(z))) * 10000) / 10000;
  const verdict = pValue < 0.05 ? (b.rate > a.rate ? "bWins" : "aWins") : "noDiff";
  return { a, b, uplift, pValue, verdict };
}
