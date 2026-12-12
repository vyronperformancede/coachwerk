"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, requireStaff } from "@/server/auth";
import { getLocale } from "@/i18n/server";
import { offProductByBarcode, offSearch } from "@/server/open-food-facts";
import { searchBaseFoods } from "@/server/base-foods";
import { importVirtualFood, searchBrandFoods } from "@/server/brand-foods";
import { loadRecipeRefs, toFoodRef, type ItemRef } from "@/server/nutrition";
import type { OffFood } from "@/lib/nutrition/open-food-facts";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { foodFormSchema, nutritionStructureSchema, recipeFormSchema } from "@/lib/validation/nutrition";
import { MICROS, parseMicrosForm } from "@/lib/nutrition/micros";
import { parseRecipeJsonLd } from "@/lib/nutrition/recipe-import";

const uuid = z.string().uuid();
const sanitize = (q: string) => q.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
const FOOD_COLS = "id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, serving_label, portions, source, source_ref";

function dbError(message: string | undefined): string {
  if (!message) return "errors.generic";
  if (message.includes("version_not_draft")) return "errors.versionNotDraft";
  if (message.includes("version_empty")) return "nutrition.editor.noDays";
  if (message.includes("not_allowed") || message.includes("forbidden")) return "errors.forbidden";
  return "errors.generic";
}

// ---------------------------------------------------------------------------
// Pläne
// ---------------------------------------------------------------------------

export async function createNutritionPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("nutrition.manage");
  const parsed = z.object({ name: z.string().trim().min(1).max(120), template: z.enum(["0", "1"]) })
    .safeParse({ name: form.get("name"), template: form.get("template") ?? "0" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { name: "errors.nameRequired" } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_nutrition_plan", { p_org: membership.organizationId, p_name: parsed.data.name, p_is_template: parsed.data.template === "1" });
  if (error || !data) return { error: dbError(error?.message) };
  redirect(`/app/ernaehrung/${data}`);
}

export async function updateNutritionPlanMetaAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("nutrition.manage");
  const parsed = z.object({ id: uuid, name: z.string().trim().min(1).max(120), description: z.string().trim().max(4000) })
    .safeParse({ id: form.get("id"), name: form.get("name"), description: form.get("description") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data } = await supabase.from("nutrition_plans").update({ name: parsed.data.name, description: parsed.data.description || null }).eq("id", parsed.data.id).select("id");
  if (!data?.length) return { error: "errors.forbidden" };
  revalidatePath(`/app/ernaehrung/${parsed.data.id}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function saveNutritionStructureAction(versionId: string, structure: unknown): Promise<{ ok: boolean; error?: string }> {
  await requirePermission("nutrition.manage");
  const id = uuid.safeParse(versionId);
  const parsed = nutritionStructureSchema.safeParse(structure);
  if (!id.success || !parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_nutrition_structure", { p_version: id.data, p_structure: parsed.data as unknown as Json });
  return error ? { ok: false, error: dbError(error.message) } : { ok: true };
}

export async function publishNutritionVersionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("nutrition.manage");
  const parsed = z.object({ versionId: uuid, planId: uuid, effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(500) })
    .safeParse({ versionId: form.get("versionId"), planId: form.get("planId"), effective_from: form.get("effective_from"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_nutrition_version", { p_version: parsed.data.versionId, p_effective_from: parsed.data.effective_from, p_note: parsed.data.note || undefined });
  if (error) return { error: dbError(error.message) };
  redirect(`/app/ernaehrung/${parsed.data.planId}?published=1`);
}

export async function createNutritionDraftAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const planId = uuid.parse(form.get("planId"));
  const supabase = await createClient();
  await supabase.rpc("create_nutrition_draft", { p_plan: planId });
  redirect(`/app/ernaehrung/${planId}`);
}

export async function duplicateNutritionPlanAction(form: FormData) {
  const { t } = await import("@/i18n/server").then((m) => m.getT());
  await requirePermission("nutrition.manage");
  const planId = uuid.parse(form.get("planId"));
  const asTemplate = form.get("template") === "1";
  const supabase = await createClient();
  const { data: plan } = await supabase.from("nutrition_plans").select("name").eq("id", planId).single();
  if (!plan) redirect("/app/ernaehrung");
  const name = `${plan.name} ${asTemplate ? "" : t("training.editor.copySuffix")}`.trim().slice(0, 120);
  const { data } = await supabase.rpc("duplicate_nutrition_plan", { p_plan: planId, p_name: name, p_is_template: asTemplate });
  redirect(data ? `/app/ernaehrung/${data}` : "/app/ernaehrung");
}

export async function archiveNutritionPlanAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const planId = uuid.parse(form.get("planId"));
  const supabase = await createClient();
  await supabase.from("nutrition_plans").update({ archived_at: new Date().toISOString() }).eq("id", planId);
  revalidatePath("/app/ernaehrung");
  redirect("/app/ernaehrung");
}

// ---------------------------------------------------------------------------
// Lebensmittel
// ---------------------------------------------------------------------------

function readFoodForm(form: FormData) {
  const keys = ["name", "brand", "barcode", "unit", "kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "salt_g", "serving_size", "serving_label",
    ...MICROS.map((m) => `micro_${m.key}`)];
  return Object.fromEntries(keys.map((k) => [k, (form.get(k) as string | null) ?? ""]));
}

export async function saveFoodAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const raw = readFoodForm(form);
  const parsed = foodFormSchema.safeParse(raw);
  const micro = parseMicrosForm((k) => raw[k] ?? null);
  if (micro.invalid.length) return { error: "errors.validation", fieldErrors: Object.fromEntries(micro.invalid.map((k) => [`micro_${k}`, "errors.validation"])), data: raw };
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.path[0] === "name" ? "errors.nameRequired" : "errors.validation";
    return { error: "errors.validation", fieldErrors, data: raw };
  }
  const supabase = await createClient();
  const existing = form.get("id") ? uuid.parse(form.get("id")) : null;
  if (existing) {
    // Übernommene Open-Food-Facts-Daten werden durch Bearbeitung zur eigenen Angabe
    const { data } = await supabase.from("foods").update({ ...parsed.data, micros: micro.micros, source: "custom" }).eq("id", existing).is("owner_client_id", null).select("id");
    if (!data?.length) return { error: "errors.forbidden", data: raw };
  } else {
    const { error } = await supabase.from("foods").insert({ ...parsed.data, micros: micro.micros, organization_id: membership.organizationId, created_by: user.id });
    if (error) return { error: error.code === "23505" ? "errors.validation" : "errors.generic", fieldErrors: error.code === "23505" ? { barcode: "errors.validation" } : undefined, data: raw };
  }
  revalidatePath("/app/ernaehrung/lebensmittel");
  redirect("/app/ernaehrung/lebensmittel?saved=1");
}

export async function archiveFoodAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("foods").update({ archived_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/app/ernaehrung/lebensmittel");
}

export async function offSearchAction(query: string): Promise<{ ok: true; items: OffFood[] } | { ok: false; error: string }> {
  await requirePermission("nutrition.manage");
  const res = await offSearch(query, await getLocale());
  if (!res.ok) return { ok: false, error: res.error === "disabled" ? "nutrition.offDisabled" : "nutrition.offUnreachable" };
  return { ok: true, items: res.data };
}

/** Übernimmt ein Produkt anhand des Barcodes – die Nährwerte werden serverseitig erneut abgerufen, nie vom Browser übernommen. */
export async function importOffFoodAction(barcode: string): Promise<{ ok: boolean; error?: string; id?: string }> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const supabase = await createClient();
  const { data: existing } = await supabase.from("foods").select("id").eq("organization_id", membership.organizationId).eq("barcode", barcode).is("owner_client_id", null).is("archived_at", null).maybeSingle();
  if (existing) return { ok: true, id: existing.id };
  const res = await offProductByBarcode(barcode, await getLocale());
  if (!res.ok) return { ok: false, error: res.error === "not_found" ? "nutrition.offNotFound" : res.error === "disabled" ? "nutrition.offDisabled" : "nutrition.offUnreachable" };
  const id = crypto.randomUUID();
  const { barcode: code, ...rest } = res.data;
  const { error } = await supabase.from("foods").insert({
    ...rest, id, barcode: code, organization_id: membership.organizationId, source: "open_food_facts", source_ref: code,
    source_retrieved_at: new Date().toISOString(), created_by: user.id,
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/app/ernaehrung/lebensmittel");
  return { ok: true, id };
}

/** Suche für den Picker im Plan-Builder und bei Rezeptzutaten. */
export async function searchItemsAction(query: string, includeRecipes: boolean): Promise<ItemRef[]> {
  const { membership } = await requireStaff();
  const supabase = await createClient();
  const q = sanitize(query);
  let foods = supabase.from("foods").select(FOOD_COLS).eq("organization_id", membership.organizationId).is("owner_client_id", null).is("archived_at", null);
  if (q) foods = /^[0-9]{6,14}$/.test(q) ? foods.eq("barcode", q) : foods.or(`name.ilike.%${q}%,brand.ilike.%${q}%`);
  const [{ data: f }, { data: r }, base, brands] = await Promise.all([
    foods.order("name").limit(30),
    includeRecipes
      ? supabase.from("recipes").select("id").eq("organization_id", membership.organizationId).is("archived_at", null).ilike("name", `%${q}%`).order("name").limit(15)
      : Promise.resolve({ data: [] as { id: string }[] }),
    searchBaseFoods(q, await getLocale()),
    searchBrandFoods(q, await getLocale()),
  ]);
  const recipes = await loadRecipeRefs((r ?? []).map((x) => x.id));
  const own = (f ?? []).map((x) => toFoodRef(x as Parameters<typeof toFoodRef>[0]));
  const ownNames = new Set(own.map((o) => o.name.toLowerCase()));
  const ownCodes = new Set((f ?? []).map((x) => x.source_ref).filter(Boolean));
  return [...[...recipes.values()], ...own, ...base.filter((b) => !ownNames.has(b.name.toLowerCase())), ...brands.filter((b) => !ownCodes.has(b.brand_barcode ?? null))];
}

/** Grunddatenbank-Treffer als Lebensmittel der Organisation übernehmen (für Pläne und Rezepte). */
export async function resolveBaseFoodAction(key: string): Promise<ItemRef | null> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const id = await importVirtualFood(key, { organizationId: membership.organizationId, ownerClientId: null, userId: user.id, locale: await getLocale() });
  if (!id) return null;
  const supabase = await createClient();
  const { data: food } = await supabase.from("foods").select(FOOD_COLS).eq("id", id).single();
  if (food) revalidatePath("/app/ernaehrung/lebensmittel");
  return food ? toFoodRef(food as Parameters<typeof toFoodRef>[0]) : null;
}

// ---------------------------------------------------------------------------
// Rezepte
// ---------------------------------------------------------------------------

export async function saveRecipeAction(payload: unknown): Promise<{ ok: boolean; error?: string; id?: string }> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const parsed = recipeFormSchema.extend({ id: uuid.nullable() }).safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { id: existing, ingredients, ...fields } = parsed.data;
  const supabase = await createClient();
  const id = existing ?? crypto.randomUUID();
  if (existing) {
    const { data } = await supabase.from("recipes").update(fields).eq("id", id).select("id");
    if (!data?.length) return { ok: false, error: "errors.forbidden" };
    await supabase.from("recipe_ingredients").delete().eq("recipe_id", id);
  } else {
    const { error } = await supabase.from("recipes").insert({ ...fields, id, organization_id: membership.organizationId, created_by: user.id });
    if (error) return { ok: false, error: "errors.generic" };
  }
  if (ingredients.length) {
    const { error } = await supabase.from("recipe_ingredients").insert(
      ingredients.map((i, idx) => ({ recipe_id: id, organization_id: membership.organizationId, food_id: i.food_id, amount: i.amount, note: i.note ?? null, sort_order: idx })),
    );
    if (error) return { ok: false, error: "errors.forbidden" };
  }
  revalidatePath("/app/ernaehrung/rezepte");
  return { ok: true, id };
}

export async function archiveRecipeAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("recipes").update({ archived_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/app/ernaehrung/rezepte");
  redirect("/app/ernaehrung/rezepte");
}

// ---------------------------------------------------------------------------
// Zuweisung & Feedback
// ---------------------------------------------------------------------------

export async function assignNutritionPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const parsed = z.object({
    clientId: uuid, planId: uuid, start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).transform((s) => s || null), individual: z.boolean(),
  }).safeParse({ clientId: form.get("clientId"), planId: form.get("planId"), start_date: form.get("start_date"), end_date: form.get("end_date") ?? "", individual: form.get("individual") === "on" });
  if (!parsed.success || (parsed.data.end_date && parsed.data.end_date < parsed.data.start_date)) return { error: "errors.validation" };
  const a = parsed.data;
  const supabase = await createClient();
  let planId = a.planId;
  if (a.individual) {
    const [{ data: plan }, { data: client }] = await Promise.all([
      supabase.from("nutrition_plans").select("name").eq("id", a.planId).single(),
      supabase.from("clients").select("first_name, last_name").eq("id", a.clientId).single(),
    ]);
    if (!plan || !client) return { error: "errors.forbidden" };
    const { data: copy, error } = await supabase.rpc("duplicate_nutrition_plan", {
      p_plan: a.planId, p_name: `${plan.name} – ${client.first_name} ${client.last_name ?? ""}`.trim().slice(0, 120), p_is_template: false, p_client: a.clientId,
    });
    if (error || !copy) return { error: dbError(error?.message) };
    const { data: ver } = await supabase.from("nutrition_plan_versions").select("id").eq("plan_id", copy).eq("status", "draft").single();
    if (ver) {
      const { error: pubErr } = await supabase.rpc("publish_nutrition_version", { p_version: ver.id, p_effective_from: a.start_date });
      if (pubErr) return { error: dbError(pubErr.message) };
    }
    planId = copy;
  } else {
    const { count } = await supabase.from("nutrition_plan_versions").select("id", { count: "exact", head: true }).eq("plan_id", planId).eq("status", "published");
    if (!count) return { error: "nutrition.assign.noPublished" };
  }
  const today = new Date().toISOString().slice(0, 10);
  // Nur ein aktiver Ernährungsplan je Kunde: bisherige beenden
  await supabase.from("nutrition_assignments").update({ status: "completed" }).eq("client_id", a.clientId).in("status", ["active", "scheduled"]);
  const { error } = await supabase.from("nutrition_assignments").insert({
    organization_id: membership.organizationId, plan_id: planId, client_id: a.clientId, start_date: a.start_date, end_date: a.end_date,
    status: a.start_date > today ? "scheduled" : "active", assigned_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/kunden/${a.clientId}`);
  return { ok: true, message: "nutrition.assign.assigned" };
}

export async function endNutritionAssignmentAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("nutrition_assignments").update({ status: "cancelled" }).eq("id", id);
  revalidatePath(`/app/kunden/${clientId}`);
}

export async function addNutritionFeedbackAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const parsed = z.object({ clientId: uuid, log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), body: z.string().trim().min(1).max(4000) })
    .safeParse({ clientId: form.get("clientId"), log_date: form.get("log_date"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("nutrition_feedback").insert({
    organization_id: membership.organizationId, client_id: parsed.data.clientId, log_date: parsed.data.log_date, author_id: user.id, body: parsed.data.body,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/kunden/${parsed.data.clientId}`);
  return { ok: true, message: "common.savedSuccess" };
}

// ---------------------------------------------------------------------------
// Rezeptimport (schema.org/Recipe) und offene Zutaten
// ---------------------------------------------------------------------------

export async function importRecipeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("nutrition.manage");
  const parsed = z.object({
    data: z.string().min(2).max(200_000), source_url: z.string().trim().max(500).regex(/^https?:\/\//).optional().or(z.literal("")),
    source_note: z.string().trim().max(300).optional(), rights: z.literal("on"),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "rights") ? "recipeImport.errors.rights" : "errors.validation" };
  const r = parseRecipeJsonLd(parsed.data.data);
  if ("error" in r) return { error: r.error };
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("recipes").insert({
    id, organization_id: membership.organizationId, created_by: user.id, name: r.name, description: r.description, instructions: r.instructions,
    servings: r.servings, prep_minutes: r.prep_minutes, tags: r.tags, pending_ingredients: r.ingredients,
    source_url: parsed.data.source_url || null, source_note: parsed.data.source_note || null,
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/ernaehrung/rezepte");
  redirect(`/app/ernaehrung/rezepte/${id}?importiert=1`);
}

/** Offene Zutat als erledigt markieren (nachdem sie im Editor einem Lebensmittel zugeordnet wurde). */
export async function resolvePendingIngredientAction(form: FormData) {
  await requirePermission("nutrition.manage");
  const id = uuid.parse(form.get("id"));
  const idx = z.coerce.number().int().min(0).max(99).parse(form.get("index"));
  const supabase = await createClient();
  const { data: r } = await supabase.from("recipes").select("pending_ingredients").eq("id", id).maybeSingle();
  if (!r) return;
  await supabase.from("recipes").update({ pending_ingredients: r.pending_ingredients.filter((_, i) => i !== idx) }).eq("id", id);
  revalidatePath(`/app/ernaehrung/rezepte/${id}`);
}
