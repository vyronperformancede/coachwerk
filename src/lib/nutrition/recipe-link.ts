import { parseRecipeJsonLd } from "./recipe-import";

/**
 * Rezept per Link (Kunden/Selbst-Tracker): schema.org/Recipe aus den JSON-LD-Blöcken einer Webseite lesen. Übernommen
 * werden nur Name, Portionen, Zeit, Zutaten und Schritte – Nährwertangaben der Quelle bewusst nicht (wie beim
 * Coach-Import). Nährwerte schätzt die App selbst aus der Grunddatenbank über die Zutatenliste.
 */
export interface LinkRecipe { name: string; servings: number; minutes: number | null; ingredients: string[]; steps: string[] }

const LD_JSON = /<script[^>]+type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;

export function recipeFromHtml(html: string): LinkRecipe | null {
  for (const m of html.matchAll(LD_JSON)) {
    const r = parseRecipeJsonLd(m[1]);
    if ("error" in r) continue;
    const steps = (r.instructions ?? "").split("\n").map((s) => s.replace(/^\d+\.\s*/, "").trim()).filter(Boolean).slice(0, 40).map((s) => s.slice(0, 1000));
    return { name: r.name, servings: Math.round(r.servings) || 1, minutes: r.prep_minutes, ingredients: r.ingredients.slice(0, 60), steps };
  }
  return null;
}

export interface IngredientLine { grams: number | null; pieces: number | null; name: string }

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const UNITS: Record<string, number> = {
  g: 1, gr: 1, gramm: 1, gram: 1, grams: 1, kg: 1000, ml: 1, l: 1000, liter: 1000, litre: 1000, cl: 10, dl: 100,
  el: 15, essl: 15, esslöffel: 15, tbsp: 15, tablespoon: 15, tablespoons: 15, "yemek kaşığı": 15,
  tl: 5, teel: 5, teelöffel: 5, tsp: 5, teaspoon: 5, teaspoons: 5, "çay kaşığı": 5,
  cup: 240, cups: 240, tasse: 240, tassen: 240, "su bardağı": 200, prise: 0.5, msp: 0.5, pinch: 0.5, "tutam": 0.5,
};
const PIECES = /^(stück|stk|st|pieces?|pcs?|adet|zehe|zehen|clove|cloves|diş|dose|dosen|can|cans|kutu)$/;

/** "200 g rote Linsen", "1 ½ EL Olivenöl", "2 Zwiebeln" → Gramm (falls Einheit bekannt) oder Stückzahl und Name. */
export function parseIngredientLine(line: string): IngredientLine | null {
  let s = line.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  const numRe = /^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[½¼¾⅓⅔])(?:\s*([½¼¾⅓⅔]))?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*/;
  const m = numRe.exec(s);
  let qty: number | null = null;
  if (m) {
    const a = m[1];
    qty = FRACTIONS[a] ?? (a.includes("/") ? Number(a.split("/")[0]) / Number(a.split("/")[1]) : Number(a.replace(",", ".")));
    if (m[2]) qty += FRACTIONS[m[2]] ?? 0;
    s = s.slice(m[0].length);
  }
  let grams: number | null = null;
  let pieces: number | null = null;
  const unitHit = Object.keys(UNITS).sort((x, y) => y.length - x.length).find((u) => s === u || s.startsWith(`${u} `) || s.startsWith(`${u}.`));
  if (qty !== null && unitHit) {
    grams = qty * UNITS[unitHit];
    s = s.slice(unitHit.length).replace(/^\.?\s*/, "");
  } else if (qty !== null) {
    const first = s.split(" ")[0]?.replace(/\.$/, "") ?? "";
    if (PIECES.test(first)) s = s.slice(first.length).replace(/^\.?\s*/, "");
    pieces = qty;
  }
  const name = s.split(",")[0].replace(/^(of|von|vom|der|die|das)\s+/, "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!name || (grams !== null && !(grams > 0 && grams <= 10000)) || (pieces !== null && !(pieces > 0 && pieces <= 100))) return null;
  return { grams: grams === null ? null : Math.round(grams * 10) / 10, pieces, name };
}

export interface Per100 { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }
export interface Estimate { kcal: number; protein_g: number; carbs_g: number; fat_g: number; matched: number; total: number }

/** Nährwerte je Portion aus Zutaten mit Treffer (Gramm × je 100 g). Zutaten ohne Menge oder Treffer zählen nicht. */
export function estimatePerServing(items: { grams: number | null; per100: Per100 | null }[], servings: number): Estimate {
  const sum = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  let matched = 0;
  for (const it of items) {
    if (it.grams === null || !it.per100 || it.per100.kcal === null) continue;
    matched++;
    for (const k of ["kcal", "protein_g", "carbs_g", "fat_g"] as const) sum[k] += ((it.per100[k] ?? 0) * it.grams) / 100;
  }
  const n = servings > 0 ? servings : 1;
  const r = (v: number) => Math.round((v / n) * 10) / 10;
  return { kcal: Math.round(sum.kcal / n), protein_g: r(sum.protein_g), carbs_g: r(sum.carbs_g), fat_g: r(sum.fat_g), matched, total: items.length };
}
