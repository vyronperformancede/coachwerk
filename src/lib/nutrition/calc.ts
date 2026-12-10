/**
 * Nährwertberechnung. Grundlage sind Angaben pro 100 g bzw. 100 ml.
 * Fehlende Angaben bleiben `null` (unbekannt) und werden nie als 0 gewertet;
 * Summen kennzeichnen, ob Werte unvollständig sind.
 */
export const NUTRIENTS = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
export type Per100 = Partial<Record<Nutrient, number | string | null>>;
export type NutrientValues = Record<Nutrient, number | null>;
export interface NutrientTotals { values: Record<Nutrient, number>; incomplete: Record<Nutrient, boolean> }

const round1 = (n: number) => Math.round(n * 10) / 10;

export function nutrientsFor(per100: Per100, amount: number): NutrientValues {
  const out = {} as NutrientValues;
  for (const k of NUTRIENTS) {
    const v = per100[k];
    out[k] = v === null || v === undefined || v === "" ? null : round1((Number(v) * amount) / 100);
  }
  return out;
}

export function emptyTotals(): NutrientTotals {
  return {
    values: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
    incomplete: { kcal: false, protein_g: false, carbs_g: false, fat_g: false, fiber_g: false },
  };
}

export function addTo(totals: NutrientTotals, v: Partial<NutrientValues>): NutrientTotals {
  const next = { values: { ...totals.values }, incomplete: { ...totals.incomplete } };
  for (const k of NUTRIENTS) {
    const x = v[k];
    if (x === null || x === undefined) next.incomplete[k] = true;
    else next.values[k] = round1(next.values[k] + Number(x));
  }
  return next;
}

export function sumNutrients(list: Partial<NutrientValues>[]): NutrientTotals {
  return list.reduce<NutrientTotals>((acc, v) => addTo(acc, v), emptyTotals());
}

export interface RecipeIngredientInput { amount: number; food: Per100 }

/** Nährwerte eines Rezepts: gesamt und pro Portion. */
export function recipeNutrients(ingredients: RecipeIngredientInput[], servings: number) {
  const total = sumNutrients(ingredients.map((i) => nutrientsFor(i.food, i.amount)));
  const perServing = emptyTotals();
  for (const k of NUTRIENTS) {
    perServing.values[k] = servings > 0 ? round1(total.values[k] / servings) : 0;
    perServing.incomplete[k] = total.incomplete[k];
  }
  return { total, perServing, weight: ingredients.reduce((s, i) => s + i.amount, 0) };
}

/** Kalorien aus Makros (Atwater 4/4/9) – nur als Plausibilitätshinweis, nicht als Ersatz fehlender Angaben. */
export function kcalFromMacros(protein: number, carbs: number, fat: number) {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

/** Wert gegen Ziel (0–1+). */
export function progress(value: number, target: number | null | undefined) {
  if (!target || target <= 0) return null;
  return value / target;
}

export interface ShoppingItem { foodId: string; name: string; unit: string; amount: number }

/**
 * Einkaufsliste für eine Woche: Mengen je Lebensmittel × Anzahl zugeordneter Wochentage.
 * Rezepte werden über ihre Zutaten (skaliert nach Portionen) aufgelöst. Bei Alternativen zählt
 * jeweils nur die erste Option einer Gruppe.
 */
export function shoppingList(
  days: { weekdays: number[]; meals: { items: { food?: { id: string; name: string; unit: string } | null; recipe?: { servings: number; ingredients: { amount: number; food: { id: string; name: string; unit: string } }[] } | null; amount: number; alternative_group: number | null }[] }[] }[],
): ShoppingItem[] {
  const map = new Map<string, ShoppingItem>();
  const add = (f: { id: string; name: string; unit: string }, amount: number) => {
    const cur = map.get(f.id) ?? { foodId: f.id, name: f.name, unit: f.unit, amount: 0 };
    cur.amount = Math.round((cur.amount + amount) * 10) / 10;
    map.set(f.id, cur);
  };
  for (const d of days) {
    const times = Math.max(d.weekdays.length, 1);
    for (const m of d.meals) {
      const seen = new Set<number>();
      for (const it of m.items) {
        if (it.alternative_group != null) {
          if (seen.has(it.alternative_group)) continue;
          seen.add(it.alternative_group);
        }
        if (it.food) add(it.food, it.amount * times);
        else if (it.recipe) {
          const factor = it.recipe.servings > 0 ? it.amount / it.recipe.servings : 0;
          for (const ing of it.recipe.ingredients) add(ing.food, ing.amount * factor * times);
        }
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
}
