// Beispieldaten für das Kühlschrank-Rezept (Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv):
// Schalter an, Funktion für die Person und die Demo-Organisation, Abo aktiv, Tagesziele und heutige Einträge
// (Frühstück + Mittag), damit für das Abendessen sinnvolle Restwerte übrig sind.
import { randomUUID } from "node:crypto";
import { berlinDay, selfClient } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const TODAY_LOGS = {
  de: [["breakfast", "Haferflocken mit Beeren und Skyr", 420, 32, 58, 8], ["lunch", "Vollkornbrot mit Putenbrust und Salat", 560, 38, 62, 16]],
  en: [["breakfast", "Oats with berries and skyr", 420, 32, 58, 8], ["lunch", "Wholegrain bread with turkey and salad", 560, 38, 62, 16]],
  tr: [["breakfast", "Meyveli ve skyr'lı yulaf", 420, 32, 58, 8], ["lunch", "Hindi göğüslü ve salatalı tam buğday ekmeği", 560, 38, 62, 16]],
};

/** @param opts.consent Einwilligung erteilt (false: Einwilligungsschritt zeigen) */
export async function prepareFridgeRecipe(admin, { email, demoOrg, locale = "de", consent = true }) {
  must(await admin.from("feature_flags").update({ enabled: true }).eq("key", "module.fridge_ai"), "Schalter");
  const me = await selfClient(admin, email);
  const full = must(await admin.from("clients").select("id, organization_id, user_id").eq("id", me.id).single(), "Person");
  for (const org of [full.organization_id, demoOrg].filter(Boolean)) {
    const cur = (await admin.from("organization_entitlement_overrides").select("extra_features").eq("organization_id", org).maybeSingle()).data;
    const extra = [...new Set([...(cur?.extra_features ?? []), "nutrition", "fridge_ai"])];
    must(await admin.from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: extra }), "Freischaltung");
    await admin.from("subscriptions").update({ status: "active", trial_end: null }).eq("organization_id", org);
  }
  await admin.from("fridge_recipe_usage").delete().eq("user_id", full.user_id);
  must(await admin.from("client_nutrition_settings").upsert({
    client_id: full.id, organization_id: full.organization_id, kcal_goal: 2100, protein_goal_g: 150, carbs_goal_g: 210, fat_goal_g: 70,
    rest_kcal_goal: null, rest_protein_goal_g: null, rest_carbs_goal_g: null, rest_fat_goal_g: null, training_weekdays: [], hide_calories: false,
  }), "Ziele");
  const today = berlinDay(0);
  await admin.from("nutrition_logs").delete().eq("client_id", full.id).eq("log_date", today);
  must(await admin.from("nutrition_logs").insert((TODAY_LOGS[locale] ?? TODAY_LOGS.de).map(([slot, name, kcal, p, c, f]) => ({
    id: randomUUID(), organization_id: full.organization_id, client_id: full.id, log_date: today, slot, name, amount: 1, unit: "serving",
    kcal, protein_g: p, carbs_g: c, fat_g: f, food_id: null, recipe_id: null,
  }))), "Einträge");
  const doc = must(await admin.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_fridge_recipe").single(), "Einwilligungstext");
  await admin.from("consent_records").delete().eq("user_id", full.user_id).eq("consent_document_id", doc.id);
  if (consent) must(await admin.from("consent_records").insert({ user_id: full.user_id, consent_document_id: doc.id, granted: true, source: "web" }), "Einwilligung");
  return { clientId: full.id, userId: full.user_id };
}
