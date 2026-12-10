/**
 * Mikronährstoffe (§17) je 100 g/ml. Werte werden nur aus Lebensmittelangaben summiert – fehlende Angaben werden
 * nie geschätzt, sondern als „unvollständig“ markiert. Keine Empfehlungen oder Bewertungen der Mengen.
 */
export const MICROS = [
  { key: "vit_a_ug", unit: "µg", group: "vitamin" }, { key: "vit_c_mg", unit: "mg", group: "vitamin" }, { key: "vit_d_ug", unit: "µg", group: "vitamin" },
  { key: "vit_e_mg", unit: "mg", group: "vitamin" }, { key: "vit_k_ug", unit: "µg", group: "vitamin" }, { key: "vit_b1_mg", unit: "mg", group: "vitamin" },
  { key: "vit_b2_mg", unit: "mg", group: "vitamin" }, { key: "vit_b6_mg", unit: "mg", group: "vitamin" }, { key: "vit_b12_ug", unit: "µg", group: "vitamin" },
  { key: "folate_ug", unit: "µg", group: "vitamin" },
  { key: "calcium_mg", unit: "mg", group: "mineral" }, { key: "magnesium_mg", unit: "mg", group: "mineral" }, { key: "potassium_mg", unit: "mg", group: "mineral" },
  { key: "sodium_mg", unit: "mg", group: "mineral" }, { key: "phosphorus_mg", unit: "mg", group: "mineral" },
  { key: "iron_mg", unit: "mg", group: "trace" }, { key: "zinc_mg", unit: "mg", group: "trace" }, { key: "iodine_ug", unit: "µg", group: "trace" },
  { key: "selenium_ug", unit: "µg", group: "trace" }, { key: "copper_mg", unit: "mg", group: "trace" },
] as const;
export type MicroKey = (typeof MICROS)[number]["key"];
export type Micros = Partial<Record<MicroKey, number>>;
export const MICRO_GROUPS = ["vitamin", "mineral", "trace"] as const;
const KEYS = new Set<string>(MICROS.map((m) => m.key));
const MAX_PER_100 = 100_000;

/** Formularwerte micro_<key> → bereinigtes Objekt (leer = keine Angabe). Ungültige Werte liefern den Schlüssel als Fehler. */
export function parseMicrosForm(get: (name: string) => string | null): { micros: Micros; invalid: MicroKey[] } {
  const micros: Micros = {}, invalid: MicroKey[] = [];
  for (const m of MICROS) {
    const raw = (get(`micro_${m.key}`) ?? "").trim().replace(",", ".");
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > MAX_PER_100) invalid.push(m.key);
    else micros[m.key] = Math.round(n * 1000) / 1000;
  }
  return { micros, invalid };
}

/** Nur bekannte Schlüssel mit gültigen Zahlen übernehmen (z. B. aus der Datenbank). */
export function cleanMicros(v: unknown): Micros {
  const out: Micros = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (KEYS.has(k) && typeof x === "number" && x >= 0 && x <= MAX_PER_100) out[k as MicroKey] = x;
  return out;
}

export interface MicroTotals { values: Partial<Record<MicroKey, number>>; missing: Partial<Record<MicroKey, number>>; items: number }

/** Summe über Positionen (Menge in g/ml). „missing“ zählt Positionen ohne Angabe für den jeweiligen Nährstoff. */
export function sumMicros(items: { micros: Micros; grams: number }[]): MicroTotals {
  const values: MicroTotals["values"] = {}, missing: MicroTotals["missing"] = {};
  for (const m of MICROS) {
    for (const i of items) {
      const v = i.micros[m.key];
      if (v === undefined) missing[m.key] = (missing[m.key] ?? 0) + 1;
      else values[m.key] = (values[m.key] ?? 0) + (v * i.grams) / 100;
    }
  }
  return { values, missing, items: items.length };
}

export function formatMicro(v: number) {
  return v >= 100 ? Math.round(v).toString() : v >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString();
}

/** Zielbereich ± Prozent (gerundet). */
export function targetRange(target: number | null | undefined, pct: number | null | undefined): [number, number] | null {
  if (!target) return null;
  if (!pct) return [target, target];
  return [Math.round(target * (1 - pct / 100)), Math.round(target * (1 + pct / 100))];
}

/** Rezept skalieren: Zutatenmengen für eine andere Portionszahl. */
export function scaleAmount(amount: number, fromServings: number, toServings: number) {
  if (fromServings <= 0) return amount;
  return Math.round(((amount * toServings) / fromServings) * 10) / 10;
}
