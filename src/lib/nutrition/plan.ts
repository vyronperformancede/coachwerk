import type { NutrientValues, Per100 } from "./calc";
import type { MealSlot } from "@/lib/validation/nutrition";

export interface FoodRef {
  kind: "food";
  id: string;
  name: string;
  brand: string | null;
  unit: "g" | "ml";
  per100: Per100;
  serving_size: number | null;
  source: string;
}
export interface RecipeRef {
  kind: "recipe";
  id: string;
  name: string;
  servings: number;
  /** Nährwerte pro Portion (null = mindestens eine Zutat ohne Angabe). */
  perServing: NutrientValues;
  ingredients: { amount: number; food: { id: string; name: string; unit: string } }[];
}
export type ItemRef = FoodRef | RecipeRef;

export interface EditorItem { key: string; ref: ItemRef; amount: number; alternative_group: number | null; notes: string }
export interface EditorMeal { key: string; slot: MealSlot; name: string; time_hint: string; notes: string; items: EditorItem[] }
export interface EditorDay {
  key: string; name: string; kind: "training" | "rest" | "custom"; weekdays: number[];
  kcal_target: number | null; protein_target_g: number | null; carbs_target_g: number | null; fat_target_g: number | null;
  fiber_target_g: number | null; water_target_ml: number | null; notes: string; meals: EditorMeal[];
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
