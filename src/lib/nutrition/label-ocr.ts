/**
 * Nährwert-Etikett aus erkanntem Text (OCR im Browser) lesen: Werte je 100 g/ml aus der ersten Zahlenspalte.
 * Deutsch, Englisch und Türkisch; ohne KI. Alle Werte bleiben vor dem Speichern editierbar.
 */
export interface LabelValues {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  sugar_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  salt_g: number | null;
}

const num = (s: string) => Number(s.replace(",", "."));
const FIRST_NUM = /<?\s*(\d{1,4}(?:[.,]\d{1,2})?)/;

type Key = keyof Omit<LabelValues, "kcal">;
const RULES: { key: Key; match: RegExp; not?: RegExp }[] = [
  { key: "sugar_g", match: /zucker|sugars?|şeker/ },
  { key: "carbs_g", match: /kohlenhydrat|carbohydrate|karbonhidrat/ },
  { key: "fat_g", match: /^\W*(fett|fat|yağ)\b|^\W*(fett|fat|yağ)\s*\d|\bfett\b|\bfat\b|\byağ\b/, not: /säure|saturate|doymuş|gesättigt/ },
  { key: "fiber_g", match: /ballaststoff|fibre|fiber|\blif\b/ },
  { key: "protein_g", match: /eiwei(ß|ss)|protein/ },
  { key: "salt_g", match: /\bsalz\b|\bsalt\b|\btuz\b/ },
];

const clean = (v: number, max: number) => (Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 100) / 100 : null);

export function parseNutritionLabel(text: string): LabelValues {
  const out: LabelValues = { kcal: null, protein_g: null, carbs_g: null, sugar_g: null, fat_g: null, fiber_g: null, salt_g: null };
  const lines = text.split(/\r?\n/).map((l) => l.toLowerCase().replace(/[|]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  // Energie: zuerst kcal, sonst kJ umrechnen
  const all = lines.join(" ");
  const kcal = /(\d{1,4}(?:[.,]\d)?)\s*kcal/.exec(all);
  if (kcal) out.kcal = clean(num(kcal[1]), 1000);
  else {
    const kj = /(\d{1,4}(?:[.,]\d)?)\s*kj/.exec(all);
    if (kj) out.kcal = clean(Math.round(num(kj[1]) / 4.184), 1000);
  }
  for (const line of lines) {
    for (const r of RULES) {
      if (out[r.key] !== null || !r.match.test(line) || r.not?.test(line)) continue;
      // Zahl nach dem Stichwort (nicht davor stehende Zahlen wie Prozentwerte)
      const kw = line.search(r.match);
      const m = FIRST_NUM.exec(line.slice(kw).replace(/^[^\d<]*/, ""));
      if (m) out[r.key] = clean(num(m[1]), 100);
      break;
    }
  }
  return out;
}

/** Mindestens Energie und zwei Makros erkannt? */
export const labelLooksComplete = (v: LabelValues) =>
  v.kcal !== null && [v.protein_g, v.carbs_g, v.fat_g].filter((x) => x !== null).length >= 2;
