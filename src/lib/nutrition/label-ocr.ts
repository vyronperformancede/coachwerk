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
  { key: "sugar_g", match: /zucker|sugars?|şeker|seker/ },
  { key: "carbs_g", match: /kohlenhydrat|carbohydrate|karbonhidrat/ },
  { key: "fat_g", match: /^\W*(fett|fat|yağ|yag)\b|^\W*(fett|fat|yağ|yag)\s*\d|\bfett\b|\bfat\b|\byağ\b|\byag\b/, not: /säure|saturate|doymuş|doymus|gesättigt/ },
  { key: "fiber_g", match: /ballaststoff|fibre|fiber|\blif\b/ },
  { key: "protein_g", match: /eiwei(ß|ss)|protein/ },
  { key: "salt_g", match: /\bsalz\b|\bsalt\b|\btuz\b/ },
];

/** Typische OCR-Verwechslungen in Zahlen: „llg“ → „11g“, „O,5“ → „0,5“. */
const fixDigits = (s: string) =>
  s.replace(/(^|[\s:])([li|o\d]+(?:[.,][li|o\d]+)?)(?=\s*g\b|\s*$)/g, (all, pre: string, tok: string) =>
    /\d/.test(tok) || /^[li|]{1,3}$/.test(tok) ? pre + tok.replace(/[li|]/g, "1").replace(/o/g, "0") : all);

/** „0,2g“ wird oft als „0,29“ gelesen: Endet eine Dezimalzahl auf 9 und folgt kein „g“, war die 9 das „g“. */
const dropMisreadG = (n: string, rest: string) => (/^\d+[.,]\d*9$/.test(n) && n.split(/[.,]/)[1].length >= 2 && !/^\s*g\b/.test(rest) ? n.slice(0, -1) : n);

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
      const seg = fixDigits(line.slice(kw).replace(/^\S+/, "")).replace(/^[^\d<]*/, "");
      const m = FIRST_NUM.exec(seg);
      if (m) out[r.key] = clean(num(dropMisreadG(m[1], seg.slice(m.index + m[0].length))), 100);
      break;
    }
  }
  return out;
}

/** Mindestens Energie und zwei Makros erkannt? */
export const labelLooksComplete = (v: LabelValues) =>
  v.kcal !== null && [v.protein_g, v.carbs_g, v.fat_g].filter((x) => x !== null).length >= 2;
