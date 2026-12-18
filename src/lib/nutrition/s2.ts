/** Runde 4 Ernährung: Protein-Preis und Essen rund ums Training (regelbasiert, ohne KI). */

/** Preis in Cent je 20 g Eiweiß; null bei fehlenden/unsinnigen Angaben. */
export function centsPer20gProtein(priceCents: number, packG: number, proteinPer100: number): number | null {
  if (!(priceCents > 0) || !(packG > 0) || !(proteinPer100 > 0) || proteinPer100 > 100) return null;
  const protein = (packG * proteinPer100) / 100;
  return Math.round((priceCents / protein) * 20 * 10) / 10;
}

export interface TrainingWindow {
  /** Trainingsbeginn (Minuten seit Mitternacht, Ortszeit) */
  start: number;
  minutes: number;
  pre: { from: number; to: number; protein_g: number; carbs_g: number };
  snack: { from: number; to: number; carbs_g: number };
  post: { from: number; to: number; protein_g: number; carbs_g: number };
}

const r5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);

/**
 * Essen rund ums Training: Mahlzeit 2–3 h vorher (0,3 g/kg Eiweiß, 1 g/kg Kohlenhydrate), kleiner Snack 30–60 min vorher
 * (0,3 g/kg Kohlenhydrate) und danach innerhalb von 2 h (0,3 g/kg Eiweiß, 0,8 g/kg Kohlenhydrate). Ohne Gewicht 75 kg.
 */
export function trainingWindow(start: number, minutes: number, weightKg: number | null): TrainingWindow {
  const kg = weightKg && weightKg >= 30 && weightKg <= 250 ? weightKg : 75;
  const end = start + minutes;
  return {
    start, minutes,
    pre: { from: start - 180, to: start - 120, protein_g: r5(kg * 0.3), carbs_g: r5(kg * 1) },
    snack: { from: start - 60, to: start - 30, carbs_g: r5(kg * 0.3) },
    post: { from: end, to: end + 120, protein_g: r5(kg * 0.3), carbs_g: r5(kg * 0.8) },
  };
}

/** Minuten seit Mitternacht → "HH:MM" (über Mitternacht hinaus umgebrochen). */
export const hhmm = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

export const parseHhmm = (s: string): number | null => {
  const m = /^(\d{2}):(\d{2})/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
