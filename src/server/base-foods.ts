import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { cleanMicros } from "@/lib/nutrition/micros";
import type { FoodRef } from "@/lib/nutrition/plan";
import type { Locale } from "@/i18n/config";

/**
 * Grunddatenbank (BLS 4.0, Max Rubner-Institut): schnelle Suche beim Tippen in der eigenen Datenbank, ohne externe Dienste.
 * Gewählte Einträge werden als Lebensmittel der Organisation gespeichert (Quelle „bls“), damit Protokoll, Pläne und
 * Rezepte unverändert mit `foods` arbeiten.
 */
const portionSchema = z.array(z.object({ de: z.string(), en: z.string(), tr: z.string(), g: z.number().positive() }));
export type BasePortion = z.infer<typeof portionSchema>[number];

const langOf = (locale: Locale) => (locale === "en" || locale === "tr" ? locale : "de");

export async function searchBaseFoods(query: string, locale: Locale, limit = 15): Promise<FoodRef[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2 || /^[0-9]{6,14}$/.test(q)) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_base_foods", { p_q: q, p_lang: langOf(locale), p_limit: limit });
  return (data ?? []).map((b) => {
    const portions = portionSchema.safeParse(b.portions);
    return {
      kind: "food" as const, id: `base:${b.id}`, base_id: b.id, name: b.name, brand: null, unit: b.unit, source: "bls",
      serving_size: portions.success && portions.data[0] ? portions.data[0].g : null,
      portions: portions.success ? portions.data.map((p) => ({ label: p[langOf(locale)], g: p.g })) : [],
      per100: { kcal: b.kcal, protein_g: b.protein_g, carbs_g: b.carbs_g, fat_g: b.fat_g, fiber_g: b.fiber_g },
      micros: cleanMicros(b.micros),
    };
  });
}

/**
 * Übernimmt einen Grunddatenbank-Eintrag in die Organisation (bzw. als eigenes Lebensmittel des Kunden) oder liefert die
 * bereits vorhandene Übernahme. Nährwerte kommen ausschließlich aus der Datenbank, nie vom Browser.
 */
export async function importBaseFood(baseId: string, opts: { organizationId: string; ownerClientId: string | null; userId: string; locale: Locale }): Promise<string | null> {
  if (!z.string().uuid().safeParse(baseId).success) return null;
  const supabase = await createClient();
  const { data: b } = await supabase.from("base_foods")
    .select("source_code, name_de, name_en, name_tr, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, salt_g, micros, portions")
    .eq("id", baseId).maybeSingle();
  if (!b) return null;
  let existing = supabase.from("foods").select("id").eq("organization_id", opts.organizationId).eq("source", "bls").eq("source_ref", b.source_code).is("archived_at", null);
  existing = opts.ownerClientId ? existing.eq("owner_client_id", opts.ownerClientId) : existing.is("owner_client_id", null);
  const { data: found } = await existing.limit(1).maybeSingle();
  if (found) return found.id;
  const lang = langOf(opts.locale);
  const name = (lang === "en" ? b.name_en : lang === "tr" ? (b.name_tr ?? b.name_en) : null) ?? b.name_de;
  const portions = portionSchema.safeParse(b.portions);
  const first = portions.success ? portions.data[0] : undefined;
  const id = crypto.randomUUID();
  const { error } = await supabase.from("foods").insert({
    id, organization_id: opts.organizationId, owner_client_id: opts.ownerClientId, created_by: opts.userId,
    name: name.slice(0, 160), unit: b.unit, kcal: b.kcal, protein_g: b.protein_g, carbs_g: b.carbs_g, fat_g: b.fat_g, fiber_g: b.fiber_g,
    sugar_g: b.sugar_g, salt_g: b.salt_g, micros: cleanMicros(b.micros),
    serving_size: first?.g ?? null, serving_label: first ? first[lang].slice(0, 60) : null,
    portions: portions.success ? portions.data.slice(0, 12).map((p) => ({ label: p[lang].slice(0, 60), g: p.g })) : [],
    source: "bls", source_ref: b.source_code, source_retrieved_at: new Date().toISOString(),
  });
  return error ? null : id;
}
