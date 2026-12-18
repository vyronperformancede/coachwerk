/**
 * Runde 3, Ernährung (ohne KI und ohne laufende Kosten):
 * - Produkt-Duell: zwei Produkte für die gewählte Menge vergleichen, Sieger nach Restmakros und Eiweißdichte.
 * - Protein-Verteilung: Eiweiß je Mahlzeit, schwache Mahlzeit mit passendem Eiweiß-Tipp.
 * - Koffein-Uhr: Abbau mit Halbwertszeit, Restmenge zur Schlafenszeit, spätester Zeitpunkt für den nächsten Kaffee.
 */
import { puzzleScore, type Macros } from "./tools";

export interface DuelSide { name: string; per100: Macros & { fiber?: number | null }; amount: number }
export interface DuelResult {
  a: Macros; b: Macros;
  /** Eiweiß je 100 kcal */
  densityA: number; densityB: number;
  /** "a" | "b" | null (gleich oder keine Restmakros) */
  fit: "a" | "b" | null;
  protein: "a" | "b" | null;
  lighter: "a" | "b" | null;
}

const scale = (m: Macros, amount: number): Macros => ({
  kcal: Math.round((m.kcal * amount) / 100), protein: Math.round((m.protein * amount) / 10) / 10,
  carbs: Math.round((m.carbs * amount) / 10) / 10, fat: Math.round((m.fat * amount) / 10) / 10,
});
const pick = (x: number, y: number, tolerance: number, higherWins: boolean): "a" | "b" | null =>
  Math.abs(x - y) <= tolerance ? null : (x > y) === higherWins ? "a" : "b";

export function productDuel(a: DuelSide, b: DuelSide, remaining: Macros | null): DuelResult {
  const ma = scale(a.per100, a.amount);
  const mb = scale(b.per100, b.amount);
  const dens = (m: Macros) => (m.kcal > 0 ? Math.round((m.protein / m.kcal) * 1000) / 10 : 0);
  let fit: "a" | "b" | null = null;
  if (remaining && remaining.kcal > 0) {
    const sa = puzzleScore(remaining, ma);
    const sb = puzzleScore(remaining, mb);
    fit = pick(sa, sb, 15, false);
  }
  return {
    a: ma, b: mb, densityA: dens(ma), densityB: dens(mb), fit,
    protein: pick(dens(ma), dens(mb), 0.5, true),
    lighter: pick(ma.kcal, mb.kcal, 10, false),
  };
}

export interface SlotProtein { slot: string; protein: number }
export interface ProteinDistribution {
  slots: { slot: string; protein: number; status: "low" | "ok" | "high" }[];
  total: number;
  /** Mahlzeit mit dem größten Abstand zu 25 g (nur Hauptmahlzeiten, die gegessen wurden oder fehlen) */
  weakest: string | null;
  /** Anteil der Mahlzeiten mit mindestens 25 g */
  goodShare: number;
}

export const PROTEIN_MIN = 25;
export const PROTEIN_MAX = 40;
const MAIN = ["breakfast", "lunch", "dinner"];

/** Eiweiß je Mahlzeit: unter 25 g gilt als schwach, über 40 g als mehr als nötig (verteilen lohnt sich). */
export function proteinDistribution(rows: SlotProtein[]): ProteinDistribution {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.slot, (by.get(r.slot) ?? 0) + (Number.isFinite(r.protein) ? r.protein : 0));
  for (const m of MAIN) if (!by.has(m)) by.set(m, 0);
  const slots = [...by.entries()].map(([slot, p]) => {
    const protein = Math.round(p);
    return { slot, protein, status: protein < PROTEIN_MIN ? "low" as const : protein > PROTEIN_MAX ? "high" as const : "ok" as const };
  });
  const order = (s: string) => { const i = ["breakfast", "snack", "lunch", "snack_2", "pre_workout", "post_workout", "dinner", "snack_3", "other"].indexOf(s); return i < 0 ? 99 : i; };
  slots.sort((x, y) => order(x.slot) - order(y.slot));
  const mains = slots.filter((s) => MAIN.includes(s.slot) && s.status === "low").sort((x, y) => x.protein - y.protein);
  const eaten = slots.filter((s) => s.protein > 0 || MAIN.includes(s.slot));
  return {
    slots, total: slots.reduce((n, s) => n + s.protein, 0),
    weakest: mains[0]?.slot ?? null,
    goodShare: eaten.length ? Math.round((eaten.filter((s) => s.protein >= PROTEIN_MIN).length / eaten.length) * 100) : 0,
  };
}

/** Eiweiß-Tipp: Menge eines Lebensmittels für etwa `need` g Eiweiß (in 10-g-Schritten, höchstens 300 g). */
export function proteinTopUp(need: number, food: { per100: Macros }): { amount: number; protein: number; kcal: number } | null {
  if (need <= 0 || food.per100.protein <= 0) return null;
  const amount = Math.min(300, Math.max(10, Math.round(((need / food.per100.protein) * 100) / 10) * 10));
  return { amount, protein: Math.round((food.per100.protein * amount) / 100), kcal: Math.round((food.per100.kcal * amount) / 100) };
}

export const CAFFEINE_HALF_LIFE_H = 5;
export const CAFFEINE_SLEEP_LIMIT_MG = 50;
export interface CaffeineDose { at: number; mg: number }

/** Koffein im Körper zum Zeitpunkt `t` (ms), Abbau mit Halbwertszeit; künftige Dosen zählen nicht. */
export function caffeineAt(doses: CaffeineDose[], t: number, halfLifeH = CAFFEINE_HALF_LIFE_H): number {
  let sum = 0;
  for (const d of doses) {
    if (d.at > t) continue;
    sum += d.mg * Math.pow(0.5, (t - d.at) / (halfLifeH * 3_600_000));
  }
  return Math.round(sum);
}

/**
 * Spätester Zeitpunkt für eine weitere Dosis (`dose` mg), damit zur Schlafenszeit höchstens `limit` mg übrig sind.
 * null = schon jetzt zu viel, auch ohne weitere Dosis.
 */
export function caffeineCutoff(doses: CaffeineDose[], bedtime: number, dose = 95, limit = CAFFEINE_SLEEP_LIMIT_MG, halfLifeH = CAFFEINE_HALF_LIFE_H): number | null {
  const left = caffeineAt(doses, bedtime, halfLifeH);
  const room = limit - left;
  if (room <= 0) return null;
  if (dose <= room) return bedtime;
  // dose * 0.5^(h/halfLife) = room → h = halfLife * log2(dose/room)
  const hours = halfLifeH * Math.log2(dose / room);
  return bedtime - Math.round(hours * 3_600_000);
}
