"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { getLocale } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { fetchPublicHtml } from "@/server/safe-fetch";
import { searchBaseFoods } from "@/server/base-foods";
import { estimatePerServing, parseIngredientLine, recipeFromHtml, type Estimate, type LinkRecipe } from "@/lib/nutrition/recipe-link";
import { MEAL_SLOTS } from "@/lib/validation/nutrition";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Selbst-Tracker brauchen Ernährung im Abo (ab Plus); Coach-Kunden sehen, was der Coach freigibt. */
async function nutritionClient() {
  const ctx = await requireClient();
  if (ctx.membership.kind === "personal" && !(await loadOrgFeatures(ctx.membership.organizationId)).has("nutrition")) return null;
  return ctx;
}

/* ---------- Rezept per Link ---------- */

export interface RecipePreview extends LinkRecipe {
  url: string;
  estimate: Estimate;
  lines: { text: string; match: string | null }[];
}

const urlSchema = z.string().trim().url().max(500).refine((u) => u.startsWith("https://"));

/** Seite laden (SSRF-geschützt), schema.org-Rezept lesen und Nährwerte aus der Grunddatenbank schätzen. */
export async function previewRecipeLinkAction(url: unknown): Promise<{ ok: true; recipe: RecipePreview } | { ok: false; error: string }> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`rlink:${ctx.user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = urlSchema.safeParse(url);
  if (!parsed.success) return { ok: false, error: "sNutrition.recipes.errors.url" };
  const page = await fetchPublicHtml(parsed.data);
  if (!page.ok) return { ok: false, error: `sNutrition.recipes.errors.${page.error === "blocked" ? "blocked" : page.error === "notHtml" ? "notHtml" : page.error === "tooLarge" ? "tooLarge" : "unreachable"}` };
  const recipe = recipeFromHtml(page.html);
  if (!recipe) return { ok: false, error: "sNutrition.recipes.errors.noRecipe" };
  const locale = await getLocale();
  const items = await Promise.all(recipe.ingredients.slice(0, 40).map(async (text) => {
    const line = parseIngredientLine(text);
    if (!line || (line.grams === null && line.pieces === null)) return { text, match: null, grams: null, per100: null };
    const [hit] = await searchBaseFoods(line.name.split(" ").slice(0, 3).join(" "), locale, 1);
    if (!hit) return { text, match: null, grams: null, per100: null };
    const grams = line.grams ?? (hit.portions?.[0]?.g ? hit.portions[0].g * line.pieces! : null);
    const n = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));
    const per100 = { kcal: n(hit.per100.kcal), protein_g: n(hit.per100.protein_g), carbs_g: n(hit.per100.carbs_g), fat_g: n(hit.per100.fat_g) };
    return { text, match: grams === null ? null : hit.name, grams, per100 };
  }));
  const estimate = estimatePerServing(items.map((i) => ({ grams: i.grams, per100: i.per100 })), recipe.servings);
  estimate.total = recipe.ingredients.length;
  return { ok: true, recipe: { ...recipe, url: page.url.slice(0, 500), estimate, lines: [...items.map((i) => ({ text: i.text, match: i.match })), ...recipe.ingredients.slice(40).map((text) => ({ text, match: null }))] } };
}

const macro = (max: number) => z.number().min(0).max(max).nullable();
const recipeSchema = z.object({
  url: urlSchema,
  name: z.string().trim().min(1).max(160),
  servings: z.number().int().min(1).max(100),
  minutes: z.number().int().min(1).max(2880).nullable(),
  ingredients: z.array(z.string().trim().min(1).max(200)).max(60),
  steps: z.array(z.string().trim().min(1).max(1000)).max(40),
  kcal: macro(5000), protein_g: macro(500), carbs_g: macro(1000), fat_g: macro(500),
  rights: z.literal(true),
});

export async function saveImportedRecipeAction(payload: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`rsave:${ctx.user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = recipeSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues.some((i) => i.path[0] === "rights") ? "sNutrition.recipes.errors.rights" : "errors.validation" };
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("client_imported_recipes").insert({
    id, organization_id: ctx.membership.organizationId, client_id: ctx.clientId, source_url: p.data.url, name: p.data.name,
    servings: p.data.servings, minutes: p.data.minutes, ingredients: p.data.ingredients, steps: p.data.steps,
    kcal: p.data.kcal, protein_g: p.data.protein_g, carbs_g: p.data.carbs_g, fat_g: p.data.fat_g,
  });
  if (error) return { ok: false, error: error.message.includes("recipe_limit") ? "sNutrition.recipes.errors.limit" : "errors.generic" };
  revalidatePath("/kunde/ernaehrung/rezepte");
  return { ok: true, id };
}

const editSchema = z.object({ id: uuid, kcal: macro(5000), protein_g: macro(500), carbs_g: macro(1000), fat_g: macro(500), servings: z.number().int().min(1).max(100) });

export async function updateImportedRecipeAction(payload: unknown): Promise<Result> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const p = editSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { id, ...rest } = p.data;
  const { error } = await supabase.from("client_imported_recipes").update(rest).eq("id", id).eq("client_id", ctx.clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath(`/kunde/ernaehrung/rezepte/${id}`);
  return { ok: true };
}

export async function deleteImportedRecipeAction(id: unknown): Promise<Result> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const p = uuid.safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_imported_recipes").delete().eq("id", p.data).eq("client_id", ctx.clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung/rezepte");
  return { ok: true };
}

const logSchema = z.object({ id: uuid, portions: z.number().min(0.25).max(20), slot: z.enum(MEAL_SLOTS), date: isoDate });

/** Portionen eines importierten Rezepts ins Ernährungstagebuch (mit den gespeicherten Nährwerten je Portion). */
export async function logImportedRecipeAction(payload: unknown): Promise<Result> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`nlog:${ctx.user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = logSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: r } = await supabase.from("client_imported_recipes").select("name, kcal, protein_g, carbs_g, fat_g").eq("id", p.data.id).eq("client_id", ctx.clientId).maybeSingle();
  if (!r || r.kcal === null) return { ok: false, error: "sNutrition.recipes.errors.noValues" };
  const sc = (v: number | string | null) => (v === null ? null : Math.round(Number(v) * p.data.portions * 10) / 10);
  const { error } = await supabase.from("nutrition_logs").insert({
    id: randomUUID(), organization_id: ctx.membership.organizationId, client_id: ctx.clientId, log_date: p.data.date, slot: p.data.slot,
    food_id: null, recipe_id: null, name: r.name.slice(0, 160), amount: p.data.portions, unit: "serving",
    kcal: sc(r.kcal), protein_g: sc(r.protein_g), carbs_g: sc(r.carbs_g), fat_g: sc(r.fat_g), fiber_g: null,
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung");
  return { ok: true };
}

/* ---------- Nährwert-Etikett ---------- */

const per100 = (max: number) => z.number().min(0).max(max).nullable();
const labelSchema = z.object({
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().max(120).nullable(),
  unit: z.enum(["g", "ml"]),
  kcal: z.number().min(0).max(1000),
  protein_g: per100(100), carbs_g: per100(100), sugar_g: per100(100), fat_g: per100(100), fiber_g: per100(100), salt_g: per100(100),
  serving_size: z.number().positive().max(5000).nullable(),
});

/** Gelesenes Etikett als eigenes Lebensmittel speichern (Werte hat die Person vorher geprüft). */
export async function saveLabelFoodAction(payload: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`label:${ctx.user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = labelSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("foods").insert({
    id, organization_id: ctx.membership.organizationId, owner_client_id: ctx.clientId, created_by: ctx.user.id, ...p.data,
    brand: p.data.brand || null,
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung");
  return { ok: true, id };
}

/* ---------- Protein-Preis ---------- */

const priceSchema = z.object({
  id: uuid.nullable(),
  name: z.string().trim().min(1).max(80),
  protein_per_100: z.number().positive().max(100),
  pack_g: z.number().positive().max(20000),
  price_cents: z.number().int().min(1).max(100000),
});

export async function saveFoodPriceAction(payload: unknown): Promise<Result> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`price:${ctx.user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = priceSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { id, ...rest } = p.data;
  const { error } = id
    ? await supabase.from("client_food_prices").update(rest).eq("id", id).eq("client_id", ctx.clientId)
    : await supabase.from("client_food_prices").insert({ id: randomUUID(), organization_id: ctx.membership.organizationId, client_id: ctx.clientId, ...rest });
  if (error) return { ok: false, error: error.message.includes("price_limit") ? "sNutrition.price.errors.limit" : "errors.generic" };
  revalidatePath("/kunde/ernaehrung/protein-preis");
  return { ok: true };
}

export async function deleteFoodPriceAction(id: unknown): Promise<Result> {
  const ctx = await nutritionClient();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const p = uuid.safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_food_prices").delete().eq("id", p.data).eq("client_id", ctx.clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung/protein-preis");
  return { ok: true };
}
