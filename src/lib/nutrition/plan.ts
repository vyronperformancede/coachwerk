import type { NutrientValues, Per100 } from "./calc";
import type { MealSlot } from "@/lib/validation/nutrition";
import type { Micros } from "./micros";

export interface FoodRef {
  kind: "food";
  id: string;
  name: string;
  brand: string | null;
  unit: "g" | "ml";
  per100: Per100;
  serving_size: number | null;
  source: string;
  /** Herkunftsschlüssel, z. B. BLS-Code (für die Abteilung in der Einkaufsliste) */
  source_ref?: string | null;
  /** Mikronährstoffe je 100 g/ml (nur vorhandene Angaben) */
  micros?: Micros;
  /**
   * Treffer aus der Grunddatenbank (BLS), noch nicht in der Organisation gespeichert. Vor der Verwendung muss er per
   * Server Action übernommen werden; `id` ist dann nur ein Platzhalter.
   */
  base_id?: string;
  /** Treffer aus dem lokalen Open-Food-Facts-Auszug, noch nicht gespeichert (wie base_id per Server Action übernehmen) */
  brand_barcode?: string;
  /** Haushaltsmaße (z. B. „1 EL“ = 10 g); leer, wenn nur Gramm/Milliliter sinnvoll sind */
  portions?: FoodPortion[];
}
export interface FoodPortion { label: string; g: number }
export interface RecipeRef {
  kind: "recipe";
  id: string;
  name: string;
  servings: number;
  /** Nährwerte pro Portion (null = mindestens eine Zutat ohne Angabe). */
  perServing: NutrientValues;
  ingredients: { amount: number; food: { id: string; name: string; unit: string; micros?: Micros; source?: string; source_ref?: string | null; portions?: FoodPortion[] } }[];
}
export type ItemRef = FoodRef | RecipeRef;

export interface EditorItem { key: string; ref: ItemRef; amount: number; alternative_group: number | null; notes: string }
export interface EditorMeal { key: string; slot: MealSlot; name: string; time_hint: string; notes: string; items: EditorItem[] }
export interface EditorDay {
  key: string; name: string; kind: "training" | "rest" | "custom"; weekdays: number[];
  kcal_target: number | null; protein_target_g: number | null; carbs_target_g: number | null; fat_target_g: number | null;
  fiber_target_g: number | null; water_target_ml: number | null; notes: string; meals: EditorMeal[];
  kcal_tolerance_pct?: number | null; macro_tolerance_pct?: number | null;
}

/** Nährwerte eines Plan-Eintrags (Lebensmittel: Menge in g/ml; Rezept: Anzahl Portionen). */
export function itemNutrients(ref: ItemRef, amount: number): NutrientValues {
  if (ref.kind === "food") {
    const out = {} as NutrientValues;
    for (const k of ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const) {
      const v = ref.per100[k];
      out[k] = v === null || v === undefined ? null : Math.round(Number(v) * amount * 10 / 100) / 10;
    }
    return out;
  }
  const out = {} as NutrientValues;
  for (const k of ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const) {
    const v = ref.perServing[k];
    out[k] = v === null ? null : Math.round(v * amount * 10) / 10;
  }
  return out;
}

/** Tagestyp für einen Wochentag (erster passender). */
export function dayForWeekday<T extends { weekdays: number[] }>(days: T[], weekday: number): T | undefined {
  return days.find((d) => d.weekdays.includes(weekday));
}

/** Positionen für die Mikronährstoff-Summe: Rezepte werden in ihre Zutaten (anteilig je Portion) aufgelöst. */
export function microItems(items: { ref: ItemRef; amount: number }[]): { micros: Micros; grams: number }[] {
  return items.flatMap(({ ref, amount }) => ref.kind === "food"
    ? [{ micros: ref.micros ?? {}, grams: amount }]
    : ref.ingredients.map((i) => ({ micros: i.food.micros ?? {}, grams: (i.amount * amount) / Math.max(ref.servings, 0.01) })));
}

/** Treffer, die erst übernommen werden müssen (Grunddatenbank oder Markenauszug). */
export const isVirtualFood = (i: ItemRef): boolean => i.kind === "food" && Boolean(i.base_id || i.brand_barcode);
