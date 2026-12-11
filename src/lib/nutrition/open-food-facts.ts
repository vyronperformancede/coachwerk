/** Abbildung eines Open-Food-Facts-Produkts auf unser Lebensmittelformat (reine Funktion, testbar). */
export interface OffFood {
  barcode: string;
  name: string;
  brand: string | null;
  unit: "g" | "ml";
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  sugar_g: number | null;
  salt_g: number | null;
  serving_size: number | null;
  serving_label: string | null;
}

const num = (v: unknown, max: number): number | null => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : null;
};
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Sprachen, für die Open Food Facts eigene Produktnamen (product_name_xx) liefert und die wir abfragen. */
export const OFF_LANGS = ["de", "en", "tr"] as const;
export type OffLang = (typeof OFF_LANGS)[number];

/** Land, dessen Produkte bei der Suche in dieser Sprache zuerst angezeigt werden (Open-Food-Facts-Tag). */
const PREFERRED_COUNTRY: Partial<Record<OffLang, string>> = { de: "en:germany", tr: "en:turkey" };

/**
 * Produktname in der gewünschten Sprache: zuerst product_name_<lang>, dann der Hauptname (product_name),
 * dann die übrigen bekannten Sprachen, zuletzt der generische Name.
 */
function pickName(p: Record<string, unknown>, lang: OffLang): string | null {
  const order = [`product_name_${lang}`, "product_name", ...OFF_LANGS.filter((l) => l !== lang).map((l) => `product_name_${l}`), "generic_name"];
  for (const key of order) {
    const v = str(p[key], 160);
    if (v) return v;
  }
  return null;
}

/** Sortiert Suchtreffer stabil so, dass im Sprachraum verkaufte Produkte zuerst kommen. */
export function rankByCountry<T>(items: { raw: unknown; item: T }[], lang: OffLang): T[] {
  const country = PREFERRED_COUNTRY[lang];
  if (!country) return items.map((x) => x.item);
  const sold = (raw: unknown) => {
    const tags = raw && typeof raw === "object" ? (raw as Record<string, unknown>).countries_tags : null;
    return Array.isArray(tags) && tags.includes(country) ? 0 : 1;
  };
  return items.map((x, i) => ({ ...x, i, s: sold(x.raw) })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.item);
}

export function mapOffProduct(raw: unknown, fallbackBarcode?: string, lang: OffLang = "de"): OffFood | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const barcode = str(p.code, 14) ?? fallbackBarcode ?? null;
  const name = pickName(p, lang);
  if (!barcode || !/^[0-9]{6,14}$/.test(barcode) || !name) return null;
  const per = String(p.nutrition_data_per ?? "100g");
  const quantity = String(p.quantity ?? "").toLowerCase();
  const unit: "g" | "ml" = per.includes("ml") || /\d\s*(ml|cl|l)\b/.test(quantity) ? "ml" : "g";
  // Energie: kcal bevorzugen; nur wenn ausschließlich kJ vorliegt, umrechnen (1 kcal = 4,184 kJ)
  let kcal = num(n["energy-kcal_100g"], 1000);
  if (kcal === null) {
    const kj = num(n["energy-kj_100g"] ?? n["energy_100g"], 4200);
    kcal = kj === null ? null : Math.round((kj / 4.184) * 10) / 10;
  }
  const serving = num(p.serving_quantity, 5000);
  return {
    barcode,
    name,
    brand: str(p.brands, 120)?.split(",")[0].trim() ?? null,
    unit,
    kcal,
    protein_g: num(n.proteins_100g, 100),
    carbs_g: num(n.carbohydrates_100g, 100),
    fat_g: num(n.fat_100g, 100),
    fiber_g: num(n.fiber_100g, 100),
    sugar_g: num(n.sugars_100g, 100),
    salt_g: num(n.salt_100g, 100),
    serving_size: serving && serving > 0 ? serving : null,
    serving_label: str(p.serving_size, 60),
  };
}
