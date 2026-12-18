/** Funktions-Pfade: Welche Bereiche, früh genutzt, gehen mit späterem Zahlen einher? */
export interface FeaturePathData { total: number; paying: number; paid: number; modules: { module: string; orgs: number; paying: number; paid: number }[] }
export interface FeaturePathRow { module: string; orgs: number; share: number; paidRate: number; lift: number | null; enough: boolean }

/** Ab dieser Zahl an Konten wird ein Vergleich angezeigt. */
export const MIN_SAMPLE = 5;

export function featurePaths(d: FeaturePathData): { baseline: number; rows: FeaturePathRow[] } {
  const baseline = d.total ? d.paid / d.total : 0;
  const rows = d.modules.map((m) => {
    const paidRate = m.orgs ? m.paid / m.orgs : 0;
    const enough = m.orgs >= MIN_SAMPLE && d.total >= MIN_SAMPLE;
    return {
      module: m.module, orgs: m.orgs, share: d.total ? m.orgs / d.total : 0, paidRate,
      lift: enough && baseline > 0 ? Math.round((paidRate / baseline) * 10) / 10 : null, enough,
    };
  });
  rows.sort((a, b) => (b.lift ?? -1) - (a.lift ?? -1) || b.orgs - a.orgs);
  return { baseline, rows };
}
