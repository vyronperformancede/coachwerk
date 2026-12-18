/**
 * Runde 3, Paket Ernährung (ohne KI und ohne laufende Kosten):
 * - Produkt-Duell: zwei Produkte (Barcode oder Suche) gegen die Restmakros des Tages vergleichen.
 * - Koffein-Uhr: Koffeinspiegel über den Tag (Halbwertszeit), Spiegel zur Schlafenszeit, letzte Tasse.
 * - Protein-Verteilung: Eiweiß je Mahlzeit gegen eine sinnvolle Menge pro Mahlzeit.
 */
import type { Macros } from "./tools";

/* ------------------------------------------------------------------ Produkt-Duell */

export interface DuelSide { name: string; amount: number; unit: "g" | "ml"; per100: Macros }
export type DuelReason = "fits" | "overKcal" | "overCarbs" | "overFat" | "moreProtein" | "fewerKcal" | "sameProfile";
export interface DuelSideResult { macros: Macros; proteinPer100kcal: number; fits: boolean; over: ("kcal" | "carbs" | "fat")[] }
export interface DuelResult { a: DuelSideResult; b: DuelSideResult; winner: "a" | "b" | "tie"; reasons: DuelReason[] }

const r1 = (n: number) => Math.round(n * 10) / 10;

export function portionMacros(side: DuelSide): Macros {
  const f = side.amount / 100;
  return { kcal: Math.round(side.per100.kcal * f), protein: r1(side.per100.protein * f), carbs: r1(side.per100.carbs * f), fat: r1(side.per100.fat * f) };
}

/** 10 % Spielraum, damit 205 kcal bei 200 kcal Rest nicht als „passt nicht“ gelten. */
const TOLERANCE = 1.1;

function sideResult(side: DuelSide, remaining: Macros | null): DuelSideResult {
  const macros = portionMacros(side);
  const over: DuelSideResult["over"] = [];
  if (remaining) {
    if (macros.kcal > remaining.kcal * TOLERANCE + 5) over.push("kcal");
    if (remaining.carbs > 0 && macros.carbs > remaining.carbs * TOLERANCE + 2) over.push("carbs");
    if (remaining.fat > 0 && macros.fat > remaining.fat * TOLERANCE + 2) over.push("fat");
  }
  const proteinPer100kcal = macros.kcal > 0 ? r1((macros.protein / macros.kcal) * 100) : 0;
  return { macros, proteinPer100kcal, fits: remaining ? over.length === 0 : true, over };
}

/**
 * Entscheidung: Passt nur eines in die Restmakros, gewinnt es. Sonst gewinnt mehr Eiweiß je 100 kcal
 * (mindestens 15 % Unterschied); sind beide gleich, gewinnt das mit weniger Kalorien (mindestens 10 % weniger).
 */
export function productDuel(a: DuelSide, b: DuelSide, remaining: Macros | null): DuelResult {
  const ra = sideResult(a, remaining);
  const rb = sideResult(b, remaining);
  const reasons: DuelReason[] = [];
  let winner: DuelResult["winner"] = "tie";
  if (ra.fits !== rb.fits) {
    winner = ra.fits ? "a" : "b";
    const loser = ra.fits ? rb : ra;
    reasons.push("fits");
    if (loser.over.includes("kcal")) reasons.push("overKcal");
    if (loser.over.includes("carbs")) reasons.push("overCarbs");
    if (loser.over.includes("fat")) reasons.push("overFat");
  } else {
    const pa = ra.proteinPer100kcal, pb = rb.proteinPer100kcal;
    const hi = Math.max(pa, pb), lo = Math.min(pa, pb);
    if (hi > 0 && (hi - lo) / hi >= 0.15) {
      winner = pa > pb ? "a" : "b";
      reasons.push("moreProtein");
    } else {
      const ka = ra.macros.kcal, kb = rb.macros.kcal;
      const max = Math.max(ka, kb);
      if (max > 0 && (max - Math.min(ka, kb)) / max >= 0.1) {
        winner = ka < kb ? "a" : "b";
        reasons.push("fewerKcal");
      } else reasons.push("sameProfile");
    }
  }
  return { a: ra, b: rb, winner, reasons };
}

/* ------------------------------------------------------------------ Koffein-Uhr */

export const CAFFEINE_PRESETS = [
  { key: "espresso", mg: 63 },
  { key: "coffee", mg: 95 },
  { key: "coldBrew", mg: 150 },
  { key: "blackTea", mg: 45 },
  { key: "greenTea", mg: 30 },
  { key: "cola", mg: 32 },
  { key: "energy", mg: 80 },
  { key: "preworkout", mg: 200 },
] as const;
export type CaffeinePreset = (typeof CAFFEINE_PRESETS)[number]["key"];

/** Grenzwerte nach EFSA für gesunde Erwachsene: 400 mg am Tag, 200 mg auf einmal. */
export const CAFFEINE_DAY_LIMIT = 400;
export const CAFFEINE_SINGLE_LIMIT = 200;
/** Unter diesem Spiegel stört Koffein den Schlaf bei den meisten kaum noch (Faustregel). */
export const CAFFEINE_SLEEP_THRESHOLD = 50;
export const HALF_LIFE_OPTIONS = [3, 4, 5, 6, 7] as const;

export interface CaffeineDose { at: number; mg: number }

/** Koffeinspiegel (mg) zum Zeitpunkt `t` (ms), einfache Kinetik: sofort aufgenommen, exponentiell abgebaut. */
export function caffeineLevel(doses: CaffeineDose[], t: number, halfLifeH: number): number {
  const k = Math.LN2 / (halfLifeH * 3_600_000);
  let sum = 0;
  for (const d of doses) if (d.at <= t) sum += d.mg * Math.exp(-k * (t - d.at));
  return sum;
}

/** Kurve in festen Schritten (für das Diagramm). */
export function caffeineCurve(doses: CaffeineDose[], from: number, to: number, halfLifeH: number, stepMin = 15): { t: number; mg: number }[] {
  const out: { t: number; mg: number }[] = [];
  for (let t = from; t <= to; t += stepMin * 60_000) out.push({ t, mg: Math.round(caffeineLevel(doses, t, halfLifeH)) });
  return out;
}

/**
 * Späteste Uhrzeit für eine weitere Dosis `mg`, damit zur Schlafenszeit höchstens `threshold` mg übrig sind.
 * Liefert null, wenn schon ohne weitere Dosis zu viel im Blut ist.
 */
export function latestDoseTime(doses: CaffeineDose[], bedtime: number, mg: number, halfLifeH: number, threshold = CAFFEINE_SLEEP_THRESHOLD): number | null {
  const base = caffeineLevel(doses, bedtime, halfLifeH);
  const room = threshold - base;
  if (room <= 0) return null;
  if (mg <= room) return bedtime;
  // mg · e^(−k·Δ) = room  →  Δ = ln(mg/room)/k
  const k = Math.LN2 / (halfLifeH * 3_600_000);
  return bedtime - Math.log(mg / room) / k;
}

export interface CaffeineDay { total: number; atBed: number; maxSingle: number; overDay: boolean; overSingle: boolean; sleepRisk: boolean }

export function caffeineDay(doses: CaffeineDose[], bedtime: number, halfLifeH: number): CaffeineDay {
  const total = doses.reduce((s, d) => s + d.mg, 0);
  const atBed = Math.round(caffeineLevel(doses, bedtime, halfLifeH));
  const maxSingle = doses.reduce((m, d) => Math.max(m, d.mg), 0);
  return { total, atBed, maxSingle, overDay: total > CAFFEINE_DAY_LIMIT, overSingle: maxSingle > CAFFEINE_SINGLE_LIMIT, sleepRisk: atBed > CAFFEINE_SLEEP_THRESHOLD };
}

/* ------------------------------------------------------------------ Protein-Verteilung */

/** Eiweiß je Mahlzeit: 0,4 g je kg Körpergewicht (Studienlage für Muskelaufbau), mindestens 20 g, höchstens 50 g. */
export function proteinPerMealTarget(weightKg: number | null): number {
  if (!weightKg || weightKg <= 0) return 25;
  return Math.min(50, Math.max(20, Math.round(weightKg * 0.4)));
}

export interface ProteinLog { day: string; slot: string; protein: number }
export interface ProteinSlot { slot: string; protein: number; hit: boolean }
export interface ProteinSplit { slots: ProteinSlot[]; hits: number; meals: number; total: number; weakest: string | null }

/** Snacks zählen nur als eigene Mahlzeit, wenn mindestens 10 g Eiweiß drin sind. */
const MAIN = new Set(["breakfast", "lunch", "dinner"]);

export function proteinSplit(logs: ProteinLog[], order: readonly string[], target: number): ProteinSplit {
  const by = new Map<string, number>();
  for (const l of logs) by.set(l.slot, (by.get(l.slot) ?? 0) + Number(l.protein || 0));
  const slots = order.filter((s) => MAIN.has(s) || (by.get(s) ?? 0) >= 10).map((s) => {
    const protein = Math.round(by.get(s) ?? 0);
    return { slot: s, protein, hit: protein >= target };
  });
  const main = slots.filter((s) => MAIN.has(s.slot));
  const weakest = main.length ? main.reduce((w, s) => (s.protein < w.protein ? s : w)).slot : null;
  return {
    slots,
    hits: slots.filter((s) => s.hit).length,
    meals: slots.filter((s) => s.protein > 0).length,
    total: Math.round([...by.values()].reduce((a, b) => a + b, 0)),
    weakest: weakest && (slots.find((s) => s.slot === weakest)!.hit ? null : weakest),
  };
}

/** Durchschnitt je Mahlzeit über mehrere Tage (nur Tage mit Einträgen). */
export function proteinWeekAverage(logs: ProteinLog[], order: readonly string[]): { slot: string; avg: number }[] {
  const days = new Set(logs.map((l) => l.day));
  if (!days.size) return [];
  const by = new Map<string, number>();
  for (const l of logs) by.set(l.slot, (by.get(l.slot) ?? 0) + Number(l.protein || 0));
  return order.filter((s) => MAIN.has(s) || (by.get(s) ?? 0) / days.size >= 5).map((s) => ({ slot: s, avg: Math.round((by.get(s) ?? 0) / days.size) }));
}

export interface ProteinBoost { id: string; name: string; unit: "g" | "ml"; amount: number; protein: number; kcal: number }

/** Lebensmittel mit viel Eiweiß je kcal aus den eigenen häufigen Lebensmitteln, Menge für `need` g Eiweiß (max. 300 g). */
export function proteinBoosts(foods: { id: string; name: string; unit: "g" | "ml"; per100: Macros }[], need: number, limit = 3): ProteinBoost[] {
  if (need <= 0) return [];
  return foods
    .filter((f) => f.per100.protein >= 8 && f.per100.kcal > 0 && f.per100.protein * 4 / f.per100.kcal >= 0.3)
    .sort((a, b) => b.per100.protein / b.per100.kcal - a.per100.protein / a.per100.kcal)
    .slice(0, limit)
    .map((f) => {
      const amount = Math.min(300, Math.max(30, Math.round((need / f.per100.protein) * 100 / 10) * 10));
      return { id: f.id, name: f.name, unit: f.unit, amount, protein: Math.round((f.per100.protein * amount) / 100), kcal: Math.round((f.per100.kcal * amount) / 100) };
    });
}
