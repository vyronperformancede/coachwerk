/** Scheiben-Rechner: welche Scheiben pro Seite für ein Zielgewicht (reine Berechnung, ohne UI). */
export const PLATE_SIZES = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] as const;
export const BAR_WEIGHTS = [20, 15, 10, 0] as const;
export const COLLAR_KG = 2.5;

export interface PlateResult {
  /** Scheiben einer Seite, schwerste zuerst */
  perSide: number[];
  /** Tatsächlich aufgelegtes Gesamtgewicht inkl. Stange und Verschlüssen */
  total: number;
  exact: boolean;
  belowBar: boolean;
}

const UNIT = 0.25; // kleinste Auflösung (0,25 kg)
const toUnits = (kg: number) => Math.round(kg / UNIT);

/**
 * Nächstes erreichbares Gewicht (bei Gleichstand das leichtere) mit möglichst wenigen Scheiben.
 * Scheiben werden immer paarweise aufgelegt; jede vorhandene Größe gilt als ausreichend oft verfügbar.
 */
export function calculatePlates(targetKg: number, barKg: number, plates: readonly number[], collars = false): PlateResult {
  const base = barKg + (collars ? 2 * COLLAR_KG : 0);
  const sizes = [...new Set(plates.filter((p) => p > 0))].sort((a, b) => b - a);
  if (!Number.isFinite(targetKg) || targetKg <= base) {
    return { perSide: [], total: base, exact: Math.abs(targetKg - base) < 1e-9, belowBar: targetKg < base };
  }
  const goal = toUnits((targetKg - base) / 2);
  const units = sizes.map(toUnits).filter((u) => u > 0);
  const limit = goal + (units.length ? Math.max(...units) : 0);
  // Dynamische Programmierung: minimale Scheibenanzahl je erreichbarer Summe einer Seite
  const count = new Array<number>(limit + 1).fill(Infinity);
  const from = new Array<number>(limit + 1).fill(-1);
  count[0] = 0;
  for (let s = 1; s <= limit; s++) {
    for (const u of units) {
      if (u <= s && count[s - u] + 1 < count[s]) { count[s] = count[s - u] + 1; from[s] = u; }
    }
  }
  let best = 0;
  for (let s = 0; s <= limit; s++) {
    if (count[s] === Infinity) continue;
    const d = Math.abs(s - goal), bd = Math.abs(best - goal);
    if (d < bd || (d === bd && s < best)) best = s;
  }
  const perSide: number[] = [];
  for (let s = best; s > 0; s -= from[s]) perSide.push(from[s] * UNIT);
  perSide.sort((a, b) => b - a);
  const total = Math.round((base + 2 * best * UNIT) * 100) / 100;
  return { perSide, total, exact: best === goal && Math.abs(goal * UNIT * 2 + base - targetKg) < 1e-9, belowBar: false };
}
