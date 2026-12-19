"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadRecipeRefs, toFoodRef, type ItemRef } from "@/server/nutrition";
import { getLocale } from "@/i18n/server";
import { offProductByBarcode, offSearch } from "@/server/open-food-facts";
import { searchBaseFoods } from "@/server/base-foods";
import { importBrandFood, importVirtualFood, searchBrandFoods } from "@/server/brand-foods";
import type { OffFood } from "@/lib/nutrition/open-food-facts";
import { nutrientsFor } from "@/lib/nutrition/calc";
import { rateLimit } from "@/lib/rate-limit";
import { foodFormSchema, logEntrySchema, MEAL_SLOTS } from "@/lib/validation/nutrition";
import type { ActionState } from "@/lib/action-state";
import { BANK_BOOST_MAX, BANK_MIN_RANGE, BANK_MIN_UNITS, BANK_MODES, PAUSE_MAX_DAYS, PAUSE_MODES, pauseDays } from "@/lib/nutrition/smart";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const FOOD_COLS = "id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, serving_label, portions, source, source_ref";
type Result = { ok: true } | { ok: false; error: string };

function done(): Result {
  revalidatePath("/kunde/ernaehrung");
  return { ok: true };
}

/** Lebensmittel der Organisation + eigene + Rezepte. Ohne Suchbegriff: Favoriten und zuletzt verwendet. */
export async function searchClientItemsAction(query: string): Promise<ItemRef[]> {
  const { membership, clientId, user } = await requireClient();
  const supabase = await createClient();
  const q = query.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
  if (!q) {
    const [{ data: fav }, { data: recent }] = await Promise.all([
      supabase.from("food_favorites").select(`foods(${FOOD_COLS})`).eq("user_id", user.id).limit(20),
      supabase.from("nutrition_logs").select(`food_id, recipe_id, foods(${FOOD_COLS})`).eq("client_id", clientId).order("created_at", { ascending: false }).limit(60),
    ]);
    const seen = new Set<string>();
    const out: ItemRef[] = [];
    for (const f of [...(fav ?? []).map((x) => x.foods), ...(recent ?? []).map((x) => x.foods)]) {
      if (f && !seen.has(f.id)) { seen.add(f.id); out.push(toFoodRef(f)); }
    }
    const recipeIds = [...new Set((recent ?? []).map((r) => r.recipe_id).filter((x): x is string => !!x))].slice(0, 10);
    return [...out.slice(0, 25), ...(await loadRecipeRefs(recipeIds)).values()];
  }
  let foods = supabase.from("foods").select(FOOD_COLS).eq("organization_id", membership.organizationId).is("archived_at", null)
    .or(`owner_client_id.is.null,owner_client_id.eq.${clientId}`);
  foods = /^[0-9]{6,14}$/.test(q) ? foods.eq("barcode", q) : foods.or(`name.ilike.%${q}%,brand.ilike.%${q}%`);
  const locale = await getLocale();
  const [{ data: f }, { data: r }, base, brands] = await Promise.all([
    foods.order("name").limit(30),
    supabase.from("recipes").select("id").eq("organization_id", membership.organizationId).is("archived_at", null).ilike("name", `%${q}%`).limit(10),
    searchBaseFoods(q, locale),
    searchBrandFoods(q, locale),
  ]);
  const own = (f ?? []).map(toFoodRef);
  const ownNames = new Set(own.map((o) => o.name.toLowerCase()));
  const ownCodes = new Set((f ?? []).map((x) => x.source_ref).filter(Boolean));
  return [
    ...(await loadRecipeRefs((r ?? []).map((x) => x.id))).values(), ...own,
    ...base.filter((b) => !ownNames.has(b.name.toLowerCase())),
    ...brands.filter((b) => !ownCodes.has(b.brand_barcode ?? null)),
  ];
}

/** Treffer aus Grunddatenbank oder Markenauszug als eigenes Lebensmittel übernehmen (bzw. vorhandene Übernahme nutzen). */
export async function resolveBaseFoodClientAction(key: string): Promise<{ ok: true; item: ItemRef } | { ok: false; error: string }> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`basefood:${user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const id = await importVirtualFood(key, { organizationId: membership.organizationId, ownerClientId: clientId, userId: user.id, locale: await getLocale() });
  if (!id) return { ok: false, error: "errors.generic" };
  const supabase = await createClient();
  const { data: food } = await supabase.from("foods").select(FOOD_COLS).eq("id", id).single();
  return food ? { ok: true, item: toFoodRef(food) } : { ok: false, error: "errors.generic" };
}

/**
 * Suche in Open Food Facts für Kunden und Selbst-Tracker (deren Organisation hat oft keine eigenen Lebensmittel).
 * Nur auf ausdrücklichen Wunsch (Button/Enter), nicht beim Tippen: Open Food Facts erlaubt nur ca. 10 Suchen pro Minute
 * und IP. Übertragen wird nur der Suchbegriff. Die Nährwerte werden bei der Auswahl per Barcode erneut serverseitig geladen.
 */
export async function searchOffClientAction(query: string): Promise<{ ok: true; items: OffFood[] } | { ok: false; error: string }> {
  const { user } = await requireClient();
  if (!rateLimit(`offsearch:${user.id}`, 6, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const res = await offSearch(query, await getLocale());
  if (!res.ok) return { ok: false, error: res.error === "disabled" ? "nutrition.offDisabled" : "nutrition.offUnreachable" };
  return { ok: true, items: res.data.filter((f) => f.kcal !== null).slice(0, 20) };
}

/** Nährwerte werden serverseitig aus der Quelle berechnet – nie vom Browser übernommen. */
async function buildLog(entry: z.infer<typeof logEntrySchema>) {
  const supabase = await createClient();
  if (entry.food_id) {
    const { data: f } = await supabase.from("foods").select(FOOD_COLS).eq("id", entry.food_id).maybeSingle();
    if (!f) return null;
    const ref = toFoodRef(f);
    const grams = entry.unit === "serving" ? (ref.serving_size ? entry.amount * ref.serving_size : null) : entry.amount;
    if (grams === null) return null;
    return { name: f.brand ? `${f.name} (${f.brand})` : f.name, unit: entry.unit === "serving" ? "serving" : f.unit, ...nutrientsFor(ref.per100, grams) };
  }
  const recipe = (await loadRecipeRefs([entry.recipe_id!])).get(entry.recipe_id!);
  if (!recipe) return null;
  const n = recipe.perServing;
  const scale = (v: number | null) => (v === null ? null : Math.round(v * entry.amount * 10) / 10);
  return { name: recipe.name, unit: "serving", kcal: scale(n.kcal), protein_g: scale(n.protein_g), carbs_g: scale(n.carbs_g), fat_g: scale(n.fat_g), fiber_g: scale(n.fiber_g) };
}

export async function addLogAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`nlog:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = logEntrySchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const built = await buildLog(parsed.data);
  if (!built) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("nutrition_logs").upsert({
    id: parsed.data.id, organization_id: membership.organizationId, client_id: clientId, log_date: parsed.data.log_date, slot: parsed.data.slot,
    food_id: parsed.data.food_id, recipe_id: parsed.data.recipe_id, amount: parsed.data.amount, note: parsed.data.note ?? null,
    portion_label: parsed.data.portion_label ?? null, ...built,
  }, { onConflict: "id" });
  return error ? { ok: false, error: "errors.generic" } : done();
}

export async function deleteLogAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  await supabase.from("nutrition_logs").delete().eq("id", id).eq("client_id", clientId);
  return done();
}

/** Mahlzeit aus dem Plan ins Protokoll übernehmen (bei Alternativen jeweils die erste Option). */
export async function copyPlanMealAction(mealId: string, date: string): Promise<Result> {
  const { membership, clientId } = await requireClient();
  if (!uuid.safeParse(mealId).success || !isoDate.safeParse(date).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: meal } = await supabase.from("meals").select("slot, meal_items(food_id, recipe_id, amount, alternative_group, sort_order)").eq("id", mealId).maybeSingle();
  if (!meal) return { ok: false, error: "errors.forbidden" };
  const seen = new Set<number>();
  const items = [...(meal.meal_items ?? [])].sort((a, b) => a.sort_order - b.sort_order).filter((i) => {
    if (i.alternative_group == null) return true;
    if (seen.has(i.alternative_group)) return false;
    seen.add(i.alternative_group);
    return true;
  });
  for (const i of items) {
    const entry = { id: crypto.randomUUID(), log_date: date, slot: meal.slot, food_id: i.food_id, recipe_id: i.recipe_id, amount: Number(i.amount), unit: i.recipe_id ? "serving" as const : "g" as const };
    const built = await buildLog(entry);
    if (!built) continue;
    await supabase.from("nutrition_logs").insert({ ...entry, organization_id: membership.organizationId, client_id: clientId, ...built });
  }
  return done();
}

export async function setWaterAction(date: string, ml: number): Promise<Result> {
  const { membership, clientId } = await requireClient();
  if (!isoDate.safeParse(date).success || !Number.isInteger(ml) || ml < 0 || ml > 20000) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("water_logs").upsert({ client_id: clientId, organization_id: membership.organizationId, log_date: date, ml, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: "errors.generic" } : done();
}

/** Siri/Kurzbefehl „Trag 500 ml Wasser ein“: Menge zum heutigen Stand addieren (öffnet /kunde/ernaehrung?wasser=500). */
export async function addWaterAction(date: string, add: number): Promise<Result> {
  const { membership, clientId } = await requireClient();
  if (!isoDate.safeParse(date).success || !Number.isInteger(add) || add < 50 || add > 2000) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data } = await supabase.from("water_logs").select("ml").eq("client_id", clientId).eq("log_date", date).maybeSingle();
  const ml = Math.min(20000, (data?.ml ?? 0) + add);
  const { error } = await supabase.from("water_logs").upsert({ client_id: clientId, organization_id: membership.organizationId, log_date: date, ml, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: "errors.generic" } : done();
}

export async function toggleFavoriteAction(foodId: string, on: boolean): Promise<Result> {
  const { membership, user } = await requireClient();
  if (!uuid.safeParse(foodId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  if (on) await supabase.from("food_favorites").upsert({ user_id: user.id, food_id: foodId, organization_id: membership.organizationId });
  else await supabase.from("food_favorites").delete().eq("user_id", user.id).eq("food_id", foodId);
  return { ok: true };
}

export async function createOwnFoodAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, clientId, user } = await requireClient();
  const raw = Object.fromEntries(["name", "brand", "barcode", "unit", "kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "salt_g", "serving_size", "serving_label"].map((k) => [k, (form.get(k) as string | null) ?? ""]));
  const parsed = foodFormSchema.safeParse(raw);
  if (!parsed.success) return { error: "errors.validation", data: raw };
  const supabase = await createClient();
  const { error } = await supabase.from("foods").insert({ ...parsed.data, organization_id: membership.organizationId, owner_client_id: clientId, created_by: user.id });
  if (error) return { error: "errors.generic", data: raw };
  return { ok: true, message: "nutrition.foodSaved" };
}

/** Barcode: zuerst eigene/Org-Lebensmittel, dann Open Food Facts (als eigenes Lebensmittel mit Quellenangabe gespeichert). */
export async function lookupBarcodeAction(code: string): Promise<{ ok: true; item: ItemRef } | { ok: false; error: string }> {
  const { membership, clientId, user } = await requireClient();
  if (!/^[0-9]{6,14}$/.test(code)) return { ok: false, error: "nutrition.offNotFound" };
  if (!rateLimit(`barcode:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: local } = await supabase.from("foods").select(FOOD_COLS).eq("organization_id", membership.organizationId).eq("barcode", code)
    .is("archived_at", null).or(`owner_client_id.is.null,owner_client_id.eq.${clientId}`).limit(1).maybeSingle();
  if (local) return { ok: true, item: toFoodRef(local) };
  const fromExtract = await importBrandFood(code, { organizationId: membership.organizationId, ownerClientId: clientId, userId: user.id, locale: await getLocale() });
  if (fromExtract) {
    const { data: f } = await supabase.from("foods").select(FOOD_COLS).eq("id", fromExtract).single();
    if (f) return { ok: true, item: toFoodRef(f) };
  }
  const res = await offProductByBarcode(code, await getLocale());
  if (!res.ok) return { ok: false, error: res.error === "not_found" ? "nutrition.offNotFound" : res.error === "disabled" ? "nutrition.offDisabled" : "nutrition.offUnreachable" };
  const id = crypto.randomUUID();
  const { barcode, ...rest } = res.data;
  const { error } = await supabase.from("foods").insert({
    ...rest, id, barcode, organization_id: membership.organizationId, owner_client_id: clientId, source: "open_food_facts", source_ref: barcode,
    source_retrieved_at: new Date().toISOString(), created_by: user.id,
  });
  if (error) return { ok: false, error: "errors.generic" };
  const { data: f } = await supabase.from("foods").select(FOOD_COLS).eq("id", id).single();
  return f ? { ok: true, item: toFoodRef(f) } : { ok: false, error: "errors.generic" };
}

export async function saveMealTemplateAction(date: string, slot: string, name: string): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const p = z.object({ date: isoDate, slot: z.enum(MEAL_SLOTS), name: z.string().trim().min(1).max(80) }).safeParse({ date, slot, name });
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: logs } = await supabase.from("nutrition_logs").select("food_id, recipe_id, amount, unit").eq("client_id", clientId).eq("log_date", p.data.date).eq("slot", p.data.slot);
  const items = (logs ?? []).filter((l) => l.food_id || l.recipe_id).map((l) => ({ food_id: l.food_id, recipe_id: l.recipe_id, amount: Number(l.amount), unit: l.unit }));
  if (!items.length) return { ok: false, error: "errors.validation" };
  const { error } = await supabase.from("saved_meals").insert({ organization_id: membership.organizationId, client_id: clientId, name: p.data.name, items });
  return error ? { ok: false, error: "errors.generic" } : done();
}

export async function applySavedMealAction(savedId: string, date: string, slot: string): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const p = z.object({ savedId: uuid, date: isoDate, slot: z.enum(MEAL_SLOTS) }).safeParse({ savedId, date, slot });
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: saved } = await supabase.from("saved_meals").select("items").eq("id", p.data.savedId).eq("client_id", clientId).maybeSingle();
  if (!saved) return { ok: false, error: "errors.forbidden" };
  const items = z.array(z.object({ food_id: uuid.nullable(), recipe_id: uuid.nullable(), amount: z.number().positive(), unit: z.enum(["g", "ml", "serving"]) })).safeParse(saved.items);
  if (!items.success) return { ok: false, error: "errors.validation" };
  for (const i of items.data) {
    const entry = { id: crypto.randomUUID(), log_date: p.data.date, slot: p.data.slot, ...i };
    const built = await buildLog(entry);
    if (built) await supabase.from("nutrition_logs").insert({ ...entry, organization_id: membership.organizationId, client_id: clientId, ...built });
  }
  return done();
}

export async function deleteSavedMealAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  await supabase.from("saved_meals").delete().eq("id", id).eq("client_id", clientId);
  return done();
}

export async function saveNutritionSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, clientId } = await requireClient();
  const allergies = String(form.get("allergies") ?? "").trim().slice(0, 2000);
  const consent = form.get("allergies_consent") === "on";
  if (allergies && !consent) return { error: "diary.allergiesConsentRequired", fieldErrors: { allergies: "diary.allergiesConsentRequired" } };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("client_nutrition_settings").select("allergies_consent_at").eq("client_id", clientId).maybeSingle();
  const { error } = await supabase.from("client_nutrition_settings").upsert({
    client_id: clientId, organization_id: membership.organizationId,
    hide_calories: form.get("hide_calories") === "on",
    hide_body_weight: form.get("hide_body_weight") === "on",
    preferences: String(form.get("preferences") ?? "").trim().slice(0, 2000) || null,
    allergies: allergies || null,
    // Leeres Feld = Widerruf: Angabe und Einwilligungszeitpunkt werden entfernt
    allergies_consent_at: allergies ? (existing?.allergies_consent_at ?? new Date().toISOString()) : null,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung");
  return { ok: true, message: "common.savedSuccess" };
}

export interface QuickItem { item: ItemRef; amount: number; unit: "g" | "ml" | "serving"; portion_label: string | null }

/** Listen für das Hinzufügen-Fenster: zuletzt verwendet (mit zuletzt gewählter Menge), Favoriten, eigene Lebensmittel. */
export async function loadQuickListsAction(): Promise<{ recent: QuickItem[]; favorites: ItemRef[]; own: ItemRef[] }> {
  const { clientId, user } = await requireClient();
  const supabase = await createClient();
  const [{ data: fav }, { data: recent }, { data: own }] = await Promise.all([
    supabase.from("food_favorites").select(`foods(${FOOD_COLS})`).eq("user_id", user.id).limit(40),
    supabase.from("nutrition_logs").select(`food_id, recipe_id, amount, unit, portion_label, foods(${FOOD_COLS})`).eq("client_id", clientId)
      .order("created_at", { ascending: false }).limit(150),
    supabase.from("foods").select(FOOD_COLS).eq("owner_client_id", clientId).is("archived_at", null).order("name").limit(60),
  ]);
  const seen = new Set<string>();
  const recentRows = (recent ?? []).filter((r) => {
    const key = r.food_id ? `f:${r.food_id}` : r.recipe_id ? `r:${r.recipe_id}` : null;
    if (!key || seen.has(key) || (r.food_id && !r.foods)) return false;
    seen.add(key);
    return true;
  }).slice(0, 30);
  const recipes = await loadRecipeRefs(recentRows.map((r) => r.recipe_id).filter((x): x is string => !!x));
  const out: QuickItem[] = recentRows.flatMap((r) => {
    const item: ItemRef | undefined = r.foods ? toFoodRef(r.foods) : r.recipe_id ? recipes.get(r.recipe_id) : undefined;
    if (!item) return [];
    const unit = r.unit === "serving" || r.unit === "ml" ? r.unit : "g";
    return [{ item, amount: Number(r.amount), unit, portion_label: r.portion_label ?? null }];
  });
  return {
    recent: out,
    favorites: (fav ?? []).flatMap((x) => (x.foods ? [toFoodRef(x.foods)] : [])),
    own: (own ?? []).map(toFoodRef),
  };
}

/** Lebensmittel bzw. Rezept eines Eintrags laden, um Menge, Portion oder Mahlzeit zu ändern. */
export async function loadLogItemAction(logId: string): Promise<{ ok: true; item: ItemRef } | { ok: false; error: string }> {
  const { clientId } = await requireClient();
  if (!uuid.safeParse(logId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: log } = await supabase.from("nutrition_logs").select(`food_id, recipe_id, foods(${FOOD_COLS})`).eq("id", logId).eq("client_id", clientId).maybeSingle();
  if (log?.foods) return { ok: true, item: toFoodRef(log.foods) };
  const recipe = log?.recipe_id ? (await loadRecipeRefs([log.recipe_id])).get(log.recipe_id) : undefined;
  return recipe ? { ok: true, item: recipe } : { ok: false, error: "errors.forbidden" };
}

const quickSchema = z.object({
  id: uuid, log_date: isoDate, slot: z.enum(MEAL_SLOTS), name: z.string().trim().min(1).max(160),
  kcal: z.number().min(0).max(20000),
  protein_g: z.number().min(0).max(2000).nullable(), carbs_g: z.number().min(0).max(2000).nullable(), fat_g: z.number().min(0).max(2000).nullable(),
});

/** Schnelleintrag ohne Lebensmittel: nur Kalorien (Makros optional), z. B. für Restaurantbesuche. */
export async function addQuickLogAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`nlog:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = quickSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
  const { error } = await supabase.from("nutrition_logs").insert({
    id: p.data.id, organization_id: membership.organizationId, client_id: clientId, log_date: p.data.log_date, slot: p.data.slot,
    food_id: null, recipe_id: null, name: p.data.name, amount: 1, unit: "serving",
    kcal: r1(p.data.kcal), protein_g: r1(p.data.protein_g), carbs_g: r1(p.data.carbs_g), fat_g: r1(p.data.fat_g), fiber_g: null,
  });
  return error ? { ok: false, error: "errors.generic" } : done();
}

/** Mahlzeit eines anderen Tages (z. B. gestern) kopieren – mit den damals gespeicherten Nährwerten. */
export async function copyDayMealAction(fromDate: string, toDate: string, fromSlot: string, toSlot: string): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  const p = z.object({ fromDate: isoDate, toDate: isoDate, fromSlot: z.enum(MEAL_SLOTS), toSlot: z.enum(MEAL_SLOTS) }).safeParse({ fromDate, toDate, fromSlot, toSlot });
  if (!p.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`nlog:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: rows } = await supabase.from("nutrition_logs")
    .select("food_id, recipe_id, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, portion_label")
    .eq("client_id", clientId).eq("log_date", p.data.fromDate).eq("slot", p.data.fromSlot).order("created_at");
  if (!rows?.length) return { ok: false, error: "diary2.nothingToCopy" };
  const { error } = await supabase.from("nutrition_logs").insert(rows.map((r) => ({
    ...r, id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId, log_date: p.data.toDate, slot: p.data.toSlot,
  })));
  return error ? { ok: false, error: "errors.generic" } : done();
}

const pauseSchema = z.object({
  from: isoDate, until: isoDate, mode: z.enum(PAUSE_MODES),
}).refine((p) => p.until >= p.from && pauseDays(p.from, p.until) <= PAUSE_MAX_DAYS);

/** Tracking-Pause mit Plan setzen (z. B. Urlaub) – höchstens 6 Wochen. */
export async function saveTrackingPauseAction(payload: unknown): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const parsed = pauseSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_nutrition_settings").upsert({
    client_id: clientId, organization_id: membership.organizationId,
    pause_from: parsed.data.from, pause_until: parsed.data.until, pause_mode: parsed.data.mode, updated_at: new Date().toISOString(),
  });
  return error ? { ok: false, error: "errors.generic" } : done();
}

/** Tracking-Pause beenden bzw. löschen. */
export async function endTrackingPauseAction(): Promise<Result> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.from("client_nutrition_settings")
    .update({ pause_from: null, pause_until: null, pause_mode: null, updated_at: new Date().toISOString() }).eq("client_id", clientId);
  return error ? { ok: false, error: "errors.generic" } : done();
}

const bankSchema = z.object({
  weekStart: z.number().int().min(0).max(6),
  mode: z.enum(BANK_MODES),
  // Abweichung vom Tagesziel je Wochentag; null = automatisch
  boost: z.array(z.number().int().min(-BANK_BOOST_MAX).max(BANK_BOOST_MAX).nullable()).length(7),
  proteinFixed: z.boolean(),
  // Untergrenze je Tag; fehlt, wenn der Coach sie festgelegt hat
  min: z.object({ unit: z.enum(BANK_MIN_UNITS), value: z.number().int().nullable() })
    .refine((m) => m.value == null || (m.value >= BANK_MIN_RANGE[m.unit][0] && m.value <= BANK_MIN_RANGE[m.unit][1])).optional(),
  // Ohne automatischen Tag muss sich alles zu null aufheben, sonst stimmt das Wochenbudget nicht
}).refine((b) => b.boost.some((v) => v == null) || b.boost.reduce<number>((s, v) => s + (v ?? 0), 0) === 0);

/** Wochenkonto einstellen: Starttag, Verteilung, Kalorien je Wochentag (als Abweichung), fixes Protein. */
export async function saveWeekBankAction(payload: unknown): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const parsed = bankSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_nutrition_settings").upsert({
    client_id: clientId, organization_id: membership.organizationId,
    week_start: parsed.data.weekStart, bank_mode: parsed.data.mode, bank_boost: parsed.data.boost as number[], bank_protein_fixed: parsed.data.proteinFixed,
    ...(parsed.data.min ? { bank_min_unit: parsed.data.min.unit, bank_min_value: parsed.data.min.value } : {}),
    updated_at: new Date().toISOString(),
  });
  return error ? { ok: false, error: "errors.generic" } : done();
}
