import "server-only";
import { cleanMicros } from "@/lib/nutrition/micros";
import { createClient } from "@/lib/supabase/server";
import { recipeNutrients, type NutrientValues } from "@/lib/nutrition/calc";
import type { EditorDay, EditorItem, FoodPortion, FoodRef, ItemRef, RecipeRef } from "@/lib/nutrition/plan";
export * from "@/lib/nutrition/plan";

const FOOD_COLS = "id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, serving_label, portions, source, source_ref, micros";

type FoodRow = { id: string; name: string; brand: string | null; unit: "g" | "ml"; kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null; serving_size: number | null; serving_label?: string | null; portions?: unknown; source: string; source_ref?: string | null; micros?: unknown };

export function toFoodRef(f: FoodRow): FoodRef {
  return {
    kind: "food", id: f.id, name: f.name, brand: f.brand, unit: f.unit, source: f.source, source_ref: f.source_ref ?? null,
    serving_size: f.serving_size === null ? null : Number(f.serving_size),
    per100: { kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, fiber_g: f.fiber_g },
    micros: cleanMicros(f.micros),
    portions: foodPortions(f),
  };
}

/** Haushaltsmaße eines Lebensmittels; ohne eigene Liste wird die Portionsgröße (falls vorhanden) zum einzigen Maß. */
export function foodPortions(f: Pick<FoodRow, "serving_size" | "serving_label" | "portions">): FoodPortion[] {
  const list = Array.isArray(f.portions)
    ? f.portions.flatMap((p) => (p && typeof p === "object" && typeof (p as FoodPortion).label === "string" && Number((p as FoodPortion).g) > 0
      ? [{ label: (p as FoodPortion).label.slice(0, 60), g: Number((p as FoodPortion).g) }] : []))
    : [];
  if (list.length) return list.slice(0, 12);
  return f.serving_size ? [{ label: f.serving_label?.trim() || "", g: Number(f.serving_size) }] : [];
}

/** Rezepte inkl. Zutaten und berechneten Nährwerten pro Portion laden. */
export async function loadRecipeRefs(ids: string[]): Promise<Map<string, RecipeRef>> {
  const out = new Map<string, RecipeRef>();
  if (!ids.length) return out;
  const supabase = await createClient();
  const { data } = await supabase
    .from("recipes")
    .select(`id, name, servings, recipe_ingredients(amount, sort_order, foods(${FOOD_COLS}))`)
    .in("id", ids);
  for (const r of data ?? []) {
    const ings = [...(r.recipe_ingredients ?? [])].sort((a, b) => a.sort_order - b.sort_order).filter((i) => i.foods);
    const calc = recipeNutrients(ings.map((i) => ({ amount: Number(i.amount), food: toFoodRef(i.foods as FoodRow).per100 })), Number(r.servings));
    const perServing = {} as NutrientValues;
    for (const k of Object.keys(calc.perServing.values) as (keyof NutrientValues)[]) {
      perServing[k] = calc.perServing.incomplete[k] ? null : calc.perServing.values[k];
    }
    out.set(r.id, {
      kind: "recipe", id: r.id, name: r.name, servings: Number(r.servings), perServing,
      ingredients: ings.map((i) => ({ amount: Number(i.amount), food: {
        id: i.foods!.id, name: i.foods!.name, unit: i.foods!.unit, micros: cleanMicros((i.foods as FoodRow).micros),
        source: i.foods!.source, source_ref: (i.foods as FoodRow).source_ref ?? null, portions: foodPortions(i.foods as FoodRow),
      } })),
    });
  }
  return out;
}

export async function loadNutritionStructure(versionId: string): Promise<EditorDay[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("nutrition_days")
    .select(`*, meals(*, meal_items(*, foods(${FOOD_COLS})))`)
    .eq("version_id", versionId)
    .order("sort_order");
  const recipeIds = new Set<string>();
  for (const d of data ?? []) for (const m of d.meals ?? []) for (const i of m.meal_items ?? []) if (i.recipe_id) recipeIds.add(i.recipe_id);
  const recipes = await loadRecipeRefs([...recipeIds]);

  return (data ?? []).map((d) => ({
    key: d.id, name: d.name, kind: d.kind as EditorDay["kind"], weekdays: d.weekdays,
    kcal_target: d.kcal_target, protein_target_g: d.protein_target_g, carbs_target_g: d.carbs_target_g, fat_target_g: d.fat_target_g,
    fiber_target_g: d.fiber_target_g, water_target_ml: d.water_target_ml, notes: d.notes ?? "",
    kcal_tolerance_pct: d.kcal_tolerance_pct, macro_tolerance_pct: d.macro_tolerance_pct,
    meals: [...(d.meals ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((m) => ({
      key: m.id, slot: m.slot, name: m.name ?? "", time_hint: m.time_hint ?? "", notes: m.notes ?? "",
      items: [...(m.meal_items ?? [])].sort((a, b) => a.sort_order - b.sort_order).flatMap((i): EditorItem[] => {
        const ref: ItemRef | undefined = i.foods ? toFoodRef(i.foods as FoodRow) : i.recipe_id ? recipes.get(i.recipe_id) : undefined;
        return ref ? [{ key: i.id, ref, amount: Number(i.amount), alternative_group: i.alternative_group, notes: i.notes ?? "" }] : [];
      }),
    })),
  }));
}

