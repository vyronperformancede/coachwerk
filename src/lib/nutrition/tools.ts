/**
 * Ernährungs-Werkzeuge (Runde 2, ohne KI und ohne laufende Kosten).
 * - Restmakro-Puzzle (M3): 1–2 deiner häufigen Lebensmittel mit Grammangaben, die deine Restmakros am besten füllen.
 * - Tauschliste (M4): Lebensmittel mit ähnlichem Makro-Profil, Menge für gleiche Kalorien.
 * - Familien-Portionen: Rezeptmengen für Erwachsene und Kinder skalieren.
 * - Kochen vorlesen: Zubereitung in Schritte teilen.
 * - Heißhunger-SOS (M9): Muster aus den eigenen Einträgen.
 */

export interface Macros { kcal: number; protein: number; carbs: number; fat: number }
export interface PuzzleFood { id: string; name: string; unit: "g" | "ml"; per100: Macros }
export interface PuzzlePart { id: string; name: string; unit: "g" | "ml"; amount: number; macros: Macros }
export interface PuzzleResult { parts: PuzzlePart[]; total: Macros; score: number }

const scale = (m: Macros, f: number): Macros => ({ kcal: m.kcal * f, protein: m.protein * f, carbs: m.carbs * f, fat: m.fat * f });
const add = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });
const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const round = (m: Macros): Macros => ({ kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) });

/** Abweichung: Makros in kcal gewichtet, Überschreiten zählt doppelt; Protein-Fehlen zählt 1,5-fach. */
export function puzzleScore(target: Macros, got: Macros): number {
  const diff = (want: number, have: number, perG: number, miss = 1) => {
    const d = (have - want) * perG;
    return d > 0 ? d * 2 : -d * miss;
  };
  return diff(target.protein, got.protein, 4, 1.5) + diff(target.carbs, got.carbs, 4) + diff(target.fat, got.fat, 9) + Math.max(0, got.kcal - target.kcal) * 0.5;
}

const STEPS = Array.from({ length: 31 }, (_, i) => i * 10); // 0..300 g in 10-g-Schritten

/**
 * Sucht die besten Kombinationen aus einem oder zwei Lebensmitteln für die Restmakros.
 * Nur sinnvoll ab 150 kcal Rest. Liefert höchstens `limit` Vorschläge mit unterschiedlichen Lebensmitteln.
 */
export function macroPuzzle(remaining: Macros, foods: PuzzleFood[], limit = 3): PuzzleResult[] {
  if (remaining.kcal < 150) return [];
  const target = { kcal: remaining.kcal, protein: Math.max(0, remaining.protein), carbs: Math.max(0, remaining.carbs), fat: Math.max(0, remaining.fat) };
  // Reine Fette (Öl, Butter) nicht als Vorschlag: niemand isst 10 g Öl als Snack
  const pool = foods.filter((f) => f.per100.kcal > 0 && profile(f.per100)[2] < 0.85).slice(0, 30);
  const results: PuzzleResult[] = [];
  const part = (f: PuzzleFood, g: number): PuzzlePart => ({ id: f.id, name: f.name, unit: f.unit, amount: g, macros: scale(f.per100, g / 100) });
  for (let i = 0; i < pool.length; i++) {
    for (let j = i; j < pool.length; j++) {
      let best: PuzzleResult | null = null;
      for (const a of STEPS) {
        if (!a) continue;
        for (const b of i === j ? [0] : STEPS) {
          if (i !== j && !b) continue;
          const parts = i === j ? [part(pool[i], a)] : [part(pool[i], a), part(pool[j], b)];
          const total = parts.reduce((s, p) => add(s, p.macros), ZERO);
          const score = puzzleScore(target, total);
          if (!best || score < best.score) best = { parts, total, score };
        }
      }
      if (best) results.push(best);
    }
  }
  results.sort((x, y) => x.score - y.score);
  const used = new Set<string>();
  const out: PuzzleResult[] = [];
  for (const r of results) {
    const key = r.parts.map((p) => p.id).sort().join("+");
    if (used.has(key) || r.parts.some((p) => out.some((o) => o.parts.some((q) => q.id === p.id)))) continue;
    used.add(key);
    out.push({ parts: r.parts.map((p) => ({ ...p, macros: round(p.macros) })), total: round(r.total), score: Math.round(r.score) });
    if (out.length >= limit) break;
  }
  return out;
}

export interface SwapOption { id: string; name: string; unit: "g" | "ml"; amount: number; macros: Macros; proteinDiff: number }

/** Anteil der Kalorien aus Protein, Kohlenhydraten und Fett. */
export function profile(m: Macros): [number, number, number] {
  const k = m.protein * 4 + m.carbs * 4 + m.fat * 9;
  if (k <= 0) return [0, 0, 0];
  return [(m.protein * 4) / k, (m.carbs * 4) / k, (m.fat * 9) / k];
}

/**
 * Tauschliste: Lebensmittel mit ähnlichem Makro-Profil (Abstand der Kalorienanteile < 0,25),
 * Menge so, dass die Kalorien gleich bleiben. Sortiert nach mehr Protein bzw. geringerem Abstand.
 */
export function swapsFor(food: PuzzleFood, amount: number, candidates: PuzzleFood[], limit = 5): SwapOption[] {
  const kcal = (food.per100.kcal * amount) / 100;
  if (kcal <= 0) return [];
  const base = profile(food.per100);
  const baseProtein = (food.per100.protein * amount) / 100;
  return candidates
    .filter((c) => c.id !== food.id && c.per100.kcal > 0 && c.name.toLowerCase() !== food.name.toLowerCase())
    .map((c) => {
      const p = profile(c.per100);
      const dist = Math.abs(p[0] - base[0]) + Math.abs(p[1] - base[1]) + Math.abs(p[2] - base[2]);
      // Ähnliche Energiedichte (höchstens Faktor 2,5), sonst würden z. B. Tomaten gegen 15 g Nudeln getauscht
      const density = c.per100.kcal / food.per100.kcal;
      const g = Math.round(((kcal / c.per100.kcal) * 100) / 5) * 5;
      const macros = round(scale(c.per100, g / 100));
      return { c, dist, g, macros, density };
    })
    .filter((x) => x.dist < 0.25 && x.g >= 5 && x.g <= 1000 && x.density <= 2.5 && x.density >= 0.4)
    .sort((a, b) => (b.macros.protein - a.macros.protein) - (a.dist - b.dist) * 20)
    .slice(0, limit)
    .map((x) => ({ id: x.c.id, name: x.c.name, unit: x.c.unit, amount: x.g, macros: x.macros, proteinDiff: Math.round(x.macros.protein - baseProtein) }));
}

/** Familien-Portionen: Kinder zählen mit 0,6 einer Erwachsenen-Portion. */
export const KID_FACTOR = 0.6;
export function familyServings(adults: number, kids: number): number {
  return Math.max(0, Math.round((adults + kids * KID_FACTOR) * 10) / 10);
}
/** Zutatenmenge für die gewünschten Portionen, auf sinnvolle Schritte gerundet. */
export function scaleAmount(amount: number, recipeServings: number, wanted: number): number {
  if (recipeServings <= 0) return amount;
  const v = (amount * wanted) / recipeServings;
  if (v >= 100) return Math.round(v / 5) * 5;
  if (v >= 10) return Math.round(v);
  return Math.round(v * 10) / 10;
}

/** Zubereitung in Schritte: Zeilen, sonst nummerierte Teile, sonst Sätze. */
export function cookingSteps(text: string | null | undefined): string[] {
  const s = (text ?? "").trim();
  if (!s) return [];
  const clean = (x: string) => x.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim();
  let parts = s.split(/\n+/).map(clean).filter(Boolean);
  if (parts.length <= 1) parts = s.split(/\s(?=\d+[.)]\s)/).map(clean).filter(Boolean);
  if (parts.length <= 1) parts = s.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/).map((x) => x.trim()).filter(Boolean);
  return parts.slice(0, 40);
}

// ---------------------------------------------------------------- M9 Heißhunger
export const CRAVING_KINDS = ["sweet", "salty", "fatty", "other"] as const;
export type CravingKind = (typeof CRAVING_KINDS)[number];
export interface CravingLog { loggedAt: string; kind: CravingKind; intensity: number; afterIntensity: number | null; outcome: "passed" | "swapped" | "ate" | null }
export type DayPart = "morning" | "afternoon" | "evening" | "night";
export const dayPart = (h: number): DayPart => (h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 22 ? "evening" : "night");

/** Muster: häufigste Tageszeit und Art, Anteil gemeisterter Attacken, mittlere Abnahme der Stärke nach dem SOS. Ab 3 Einträgen. */
export function cravingPattern(logs: CravingLog[], timeZone = "Europe/Berlin") {
  if (logs.length < 3) return null;
  const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone });
  const count = <T extends string>(xs: T[]) => {
    const m = new Map<T, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  };
  const [part, partN] = count(logs.map((l) => dayPart(Number(hourFmt.format(new Date(l.loggedAt))))));
  const [kind] = count(logs.map((l) => l.kind));
  const decided = logs.filter((l) => l.outcome);
  const mastered = decided.length ? Math.round((decided.filter((l) => l.outcome !== "ate").length / decided.length) * 100) : null;
  const drops = logs.filter((l) => l.afterIntensity != null).map((l) => l.intensity - l.afterIntensity!);
  const drop = drops.length ? Math.round((drops.reduce((a, b) => a + b, 0) / drops.length) * 10) / 10 : null;
  return { part, partShare: Math.round((partN / logs.length) * 100), kind, mastered, drop, total: logs.length };
}
