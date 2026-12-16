import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoDateInTz } from "@/lib/training-schedule";
import { foodPortions, loadNutritionStructure, loadRecipeRefs } from "@/server/nutrition";
import type { EditorDay, FoodPortion } from "@/lib/nutrition/plan";
import { shopCategory, type ShopFood, type ShopPlanDay, type ShopPlanItem, type ShoppingState } from "@/lib/nutrition/shopping";

type FoodLike = { id: string; name: string; unit: string; source?: string; source_ref?: string | null; portions?: FoodPortion[] };

/** Maße, die beim Einkaufen nichts sagen (Löffel, Handvoll, „1 Portion“). */
const VAGUE = /portion|serving|porsiyon|\b(el|tl|tbsp|tsp)\b|kaşı|handvoll|handful|avuç|tasse|\bcup\b|bardağ|prise|pinch|tutam/i;

/** Erstes zählbares Haushaltsmaß für die Stückzahl-Angabe („≈ 6 × 1 Stück“, „≈ 2 × 1 Becher“). */
const firstPortion = (p?: FoodPortion[]) => p?.find((x) => x.label.trim() && x.g > 0 && !VAGUE.test(x.label)) ?? null;

export function toShopFood(f: FoodLike): ShopFood {
  return { id: f.id, name: f.name, unit: f.unit, category: shopCategory(f.name, f.source, f.source_ref), portion: firstPortion(f.portions) };
}

/** Plan-Struktur auf das Nötigste für die Einkaufsliste reduzieren (geht als Prop an den Browser). */
export function toShopDays(days: EditorDay[]): ShopPlanDay[] {
  return days.map((d) => ({
    key: d.key, name: d.name, weekdays: d.weekdays,
    meals: d.meals.map((m) => ({
      key: m.key, name: m.name, slot: m.slot,
      items: m.items.map((i): ShopPlanItem => ({
        amount: i.amount, alternative_group: i.alternative_group,
        food: i.ref.kind === "food" ? toShopFood(i.ref) : null,
        recipe: i.ref.kind === "recipe" ? { name: i.ref.name, servings: i.ref.servings, ingredients: i.ref.ingredients.map((x) => ({ amount: x.amount, food: toShopFood(x.food) })) } : null,
      })),
    })),
  }));
}

export type ShoppingSource = { kind: "plan"; days: ShopPlanDay[] } | { kind: "diary"; days: ShopPlanDay[]; from: string; to: string } | { kind: "none" };

const DIARY_DAYS = 7;

/**
 * Grundlage der Einkaufsliste: aktiver Ernährungsplan; ohne Plan die Einträge der letzten 7 Tage aus dem Tagebuch
 * (als ein durchschnittlicher Tag, z. B. für Selbst-Tracker, die immer ähnlich essen).
 */
export async function loadShoppingSource(clientId: string, today = isoDateInTz(new Date())): Promise<ShoppingSource> {
  const supabase = await createClient();
  const { data: a } = await supabase.from("nutrition_assignments").select("plan_id").eq("client_id", clientId).in("status", ["active", "scheduled"])
    .lte("start_date", today).order("start_date", { ascending: false }).limit(1).maybeSingle();
  const { data: versionId } = a ? await supabase.rpc("nutrition_version_on", { p_plan: a.plan_id, p_date: today }) : { data: null };
  if (versionId) {
    const days = toShopDays(await loadNutritionStructure(versionId));
    if (days.some((d) => d.meals.some((m) => m.items.length))) return { kind: "plan", days };
  }

  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (DIARY_DAYS - 1));
  const from = start.toISOString().slice(0, 10);
  const to = end.toISOString().slice(0, 10);
  const { data: logs } = await supabase.from("nutrition_logs")
    .select("slot, amount, unit, recipe_id, foods(id, name, unit, source, source_ref, portions, serving_size, serving_label)")
    .eq("client_id", clientId).gte("log_date", from).lte("log_date", to).limit(1000);
  const recipeIds = [...new Set((logs ?? []).filter((l) => l.recipe_id && l.unit === "serving").map((l) => l.recipe_id!))];
  const recipes = await loadRecipeRefs(recipeIds);
  const items: ShopPlanItem[] = [];
  for (const l of logs ?? []) {
    const amount = Number(l.amount) / DIARY_DAYS;
    if (l.recipe_id && l.unit === "serving") {
      const r = recipes.get(l.recipe_id);
      if (r) items.push({ amount, alternative_group: null, recipe: { name: r.name, servings: r.servings, ingredients: r.ingredients.map((x) => ({ amount: x.amount, food: toShopFood(x.food) })) } });
    } else if (l.foods && l.unit !== "serving") {
      const f = l.foods;
      items.push({ amount, alternative_group: null, food: toShopFood({ ...f, source_ref: f.source_ref, portions: foodPortions(f) }) });
    }
  }
  if (!items.length) return { kind: "none" };
  return { kind: "diary", from, to, days: [{ key: "diary", name: "", weekdays: [], meals: [{ key: "all", name: "", items }] }] };
}

export async function loadShoppingState(clientId: string): Promise<ShoppingState | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("client_shopping_lists").select("period_start, period_days, people, checked, extras").eq("client_id", clientId).maybeSingle();
  if (!data) return null;
  return {
    period_start: data.period_start, period_days: data.period_days, people: data.people, checked: data.checked ?? [],
    extras: Array.isArray(data.extras) ? (data.extras as { id: string; name: string }[]) : [],
  };
}
