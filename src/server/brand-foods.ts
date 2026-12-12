import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FoodRef } from "@/lib/nutrition/plan";
import type { Locale } from "@/i18n/config";
import { importBaseFood } from "@/server/base-foods";

/**
 * Markenprodukte aus dem lokalen Open-Food-Facts-Auszug (ODbL): Suche beim Tippen ohne externe Anfrage.
 * Gewählte Produkte werden wie bisher als Lebensmittel mit Quelle „open_food_facts“ gespeichert.
 */
export async function searchBrandFoods(query: string, locale: Locale, limit = 8): Promise<FoodRef[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 3 || /^[0-9]{6,14}$/.test(q)) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_brand_foods", { p_q: q, p_lang: locale, p_limit: limit * 2 });
  const seen = new Set<string>();
  const out: FoodRef[] = [];
  for (const b of data ?? []) {
    // Open Food Facts enthält dasselbe Produkt oft mehrfach (verschiedene Packungsgrößen/Barcodes)
    const key = `${b.name.toLowerCase()}|${(b.brand ?? "").toLowerCase()}|${Math.round(Number(b.kcal))}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      kind: "food", id: `brand:${b.barcode}`, brand_barcode: b.barcode, name: b.name, brand: b.brand, unit: b.unit, source: "open_food_facts",
      serving_size: b.serving_size === null ? null : Number(b.serving_size),
      per100: { kcal: b.kcal, protein_g: b.protein_g, carbs_g: b.carbs_g, fat_g: b.fat_g, fiber_g: b.fiber_g },
      portions: b.serving_size ? [{ label: (b.serving_label ?? "").slice(0, 60), g: Number(b.serving_size) }] : [],
    });
    if (out.length >= limit) break;
  }
  return out;
}

type Ctx = { organizationId: string; ownerClientId: string | null; userId: string; locale: Locale };

/** Produkt aus dem lokalen Auszug als Lebensmittel übernehmen (bzw. vorhandene Übernahme nutzen). */
export async function importBrandFood(barcode: string, ctx: Ctx): Promise<string | null> {
  if (!/^[0-9]{8,14}$/.test(barcode)) return null;
  const supabase = await createClient();
  let existing = supabase.from("foods").select("id").eq("organization_id", ctx.organizationId).eq("barcode", barcode).is("archived_at", null);
  existing = ctx.ownerClientId ? existing.or(`owner_client_id.is.null,owner_client_id.eq.${ctx.ownerClientId}`) : existing.is("owner_client_id", null);
  const { data: found } = await existing.limit(1).maybeSingle();
  if (found) return found.id;
  const { data: b } = await supabase.from("brand_foods")
    .select("barcode, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, salt_g, serving_size, serving_label, imported_at")
    .eq("barcode", barcode).maybeSingle();
  if (!b) return null;
  const id = crypto.randomUUID();
  const { error } = await supabase.from("foods").insert({
    id, organization_id: ctx.organizationId, owner_client_id: ctx.ownerClientId, created_by: ctx.userId,
    name: b.name, brand: b.brand, barcode: b.barcode, unit: b.unit, kcal: b.kcal, protein_g: b.protein_g, carbs_g: b.carbs_g, fat_g: b.fat_g,
    fiber_g: b.fiber_g, sugar_g: b.sugar_g, salt_g: b.salt_g, serving_size: b.serving_size, serving_label: b.serving_label,
    portions: b.serving_size ? [{ label: (b.serving_label ?? "").slice(0, 60), g: Number(b.serving_size) }] : [],
    source: "open_food_facts", source_ref: b.barcode, source_retrieved_at: b.imported_at,
  });
  return error ? null : id;
}

/** Treffer aus Grunddatenbank („base:<id>“) oder Markenauszug („brand:<barcode>“) übernehmen. */
export async function importVirtualFood(key: string, ctx: Ctx): Promise<string | null> {
  if (key.startsWith("brand:")) return importBrandFood(key.slice(6), ctx);
  return importBaseFood(key.startsWith("base:") ? key.slice(5) : key, ctx);
}
