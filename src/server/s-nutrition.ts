import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadShoppingSource } from "@/server/shopping";
import { parseHhmm, trainingWindow, type TrainingWindow } from "@/lib/nutrition/s2";

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 0 = Montag … 6 = Sonntag */
const weekdayOf = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

export interface WindowDay { date: string; offset: number; window: TrainingWindow }

/** Essen rund ums Training: nächster Trainingstag (heute oder in den nächsten 7 Tagen) aus den festen Trainingszeiten. */
export async function loadTrainingNutrition(clientId: string, today: string): Promise<{ hasSchedule: boolean; weightKg: number | null; next: WindowDay | null; weekdays: number[] }> {
  const supabase = await createClient();
  const [{ data: s }, { data: w }] = await Promise.all([
    supabase.from("training_schedules").select("weekdays, start_time, minutes").eq("client_id", clientId).maybeSingle(),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "weight").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const weightKg = w?.value != null ? Number(w.value) : null;
  if (!s) return { hasSchedule: false, weightKg, next: null, weekdays: [] };
  const start = parseHhmm(String(s.start_time));
  if (start === null) return { hasSchedule: false, weightKg, next: null, weekdays: [] };
  const days = (s.weekdays ?? []).map(Number);
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i);
    if (days.includes(weekdayOf(date))) return { hasSchedule: true, weightKg, weekdays: days, next: { date, offset: i, window: trainingWindow(start, s.minutes, weightKg) } };
  }
  return { hasSchedule: true, weightKg, next: null, weekdays: days };
}

export interface ImportedRecipeRow {
  id: string; source_url: string; name: string; servings: number; minutes: number | null; ingredients: string[]; steps: string[];
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; created_at: string;
}
const RECIPE_COLS = "id, source_url, name, servings, minutes, ingredients, steps, kcal, protein_g, carbs_g, fat_g, created_at";
const num = (v: number | string | null) => (v === null ? null : Number(v));
const toRow = (r: Record<string, unknown>): ImportedRecipeRow => ({
  ...(r as unknown as ImportedRecipeRow),
  kcal: num(r.kcal as number | null), protein_g: num(r.protein_g as number | null), carbs_g: num(r.carbs_g as number | null), fat_g: num(r.fat_g as number | null),
});

export async function loadImportedRecipes(clientId: string): Promise<ImportedRecipeRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("client_imported_recipes").select(RECIPE_COLS).eq("client_id", clientId).order("created_at", { ascending: false }).limit(100);
  return (data ?? []).map(toRow);
}

export async function loadImportedRecipe(clientId: string, id: string): Promise<ImportedRecipeRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("client_imported_recipes").select(RECIPE_COLS).eq("client_id", clientId).eq("id", id).maybeSingle();
  return data ? toRow(data) : null;
}

export interface FoodPriceRow { id: string; name: string; protein_per_100: number; pack_g: number; price_cents: number }

/** Gespeicherte Preise und Vorschläge aus der Einkaufsliste (Lebensmittel mit mindestens 5 g Eiweiß je 100 g). */
export async function loadFoodPrices(clientId: string, today: string): Promise<{ prices: FoodPriceRow[]; suggestions: { name: string; protein_per_100: number }[] }> {
  const supabase = await createClient();
  const [{ data }, source] = await Promise.all([
    supabase.from("client_food_prices").select("id, name, protein_per_100, pack_g, price_cents").eq("client_id", clientId).order("name").limit(60),
    loadShoppingSource(clientId, today),
  ]);
  const prices = (data ?? []).map((p) => ({ ...p, protein_per_100: Number(p.protein_per_100), pack_g: Number(p.pack_g) }));
  const ids = new Set<string>();
  if (source.kind !== "none") {
    for (const d of source.days) for (const m of d.meals) for (const it of m.items) {
      if (it.food) ids.add(it.food.id);
      for (const ing of it.recipe?.ingredients ?? []) ids.add(ing.food.id);
    }
  }
  let suggestions: { name: string; protein_per_100: number }[] = [];
  if (ids.size) {
    const { data: foods } = await supabase.from("foods").select("name, protein_g").in("id", [...ids].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200));
    const have = new Set(prices.map((p) => p.name.toLowerCase()));
    const seen = new Set<string>();
    suggestions = (foods ?? [])
      .filter((f) => Number(f.protein_g ?? 0) >= 5 && !have.has(f.name.toLowerCase()) && !seen.has(f.name.toLowerCase()) && seen.add(f.name.toLowerCase()))
      .map((f) => ({ name: f.name.slice(0, 80), protein_per_100: Math.round(Number(f.protein_g) * 10) / 10 }))
      .sort((a, b) => b.protein_per_100 - a.protein_per_100).slice(0, 12);
  }
  return { prices, suggestions };
}
