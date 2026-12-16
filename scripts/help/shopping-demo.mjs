// Einkaufsliste/Meal-Prep: Ernährungsplan mit Mahlzeiten und Rezept für Lena (Demo-Organisation), nur lokal und fiktiv.
// Lebensmittel aus der Grunddatenbank (BLS 4.0); Namen von Plan, Tagestypen, Rezept und Lebensmitteln je Aufnahmesprache.

const PLAN_TAG = "demo:shopping";
const T = {
  plan: { de: "Muskelaufbau mit Meal-Prep", en: "Muscle gain with meal prep", tr: "Meal prep ile kas kazanımı" },
  training: { de: "Trainingstag", en: "Training day", tr: "Antrenman günü" },
  rest: { de: "Ruhetag", en: "Rest day", tr: "Dinlenme günü" },
  chili: { de: "Chili con Carne", en: "Chili con carne", tr: "Chili con carne" },
};

// [BLS-Code, Menge in g]
const CHILI = [["U010100", 500], ["H742902", 260], ["G543100", 300], ["G480100", 160], ["G561100", 400], ["Q120000", 10]];
// Mahlzeiten je Tagestyp: [Slot, [[Code | "chili", Menge, Alternativgruppe?], …]]
const DAYS = {
  training: [
    ["breakfast", [["C133000", 80], ["M710100", 150], ["F304100", 60], ["F503100", 120]]],
    ["lunch", [["V416100", 150], ["C352000", 80, 1], ["K420100", 250, 1], ["G312100", 150], ["Q120000", 10]]],
    ["snack", [["M713100", 250], ["F110100", 150]]],
    ["dinner", [["chili", 1]]],
  ],
  rest: [
    ["breakfast", [["B101000", 100], ["E111100", 110], ["M820100", 20], ["G561100", 100]]],
    ["lunch", [["chili", 1]]],
    ["snack", [["M713100", 250], ["H120100", 25]]],
    ["dinner", [["T410100", 125], ["G211100", 150], ["C352000", 70], ["G520100", 200]]],
  ],
};
const CODES = [...new Set([...CHILI.map(([c]) => c), ...Object.values(DAYS).flatMap((d) => d.flatMap(([, items]) => items.map(([c]) => c)))].filter((c) => c !== "chili"))];
const lang = (l) => (["en", "tr"].includes(l) ? l : "de");
const nameIn = (b, l) => (l === "en" ? b.name_en : l === "tr" ? (b.name_tr ?? b.name_en) : null) ?? b.name_de;
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

/** Plan anlegen (oder vorhandenen Demo-Plan behalten) und Lena zuweisen. Gibt die Plan-ID zurück. */
export async function seedShoppingPlan(admin, { org, coachUserId, clientId, day }) {
  const existing = (await admin.from("nutrition_plans").select("id").eq("organization_id", org).eq("description", PLAN_TAG).maybeSingle()).data;
  if (existing) return existing.id;
  const base = Object.fromEntries(must(await admin.from("base_foods").select("source_code, name_de, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, salt_g, portions").in("source_code", CODES), "Grunddatenbank").map((b) => [b.source_code, b]));
  const foodIds = {};
  must(await admin.from("foods").insert(CODES.filter((c) => base[c]).map((c) => {
    const b = base[c]; const id = crypto.randomUUID(); foodIds[c] = id;
    return { id, organization_id: org, created_by: coachUserId, name: b.name_de, unit: b.unit, kcal: b.kcal, protein_g: b.protein_g, carbs_g: b.carbs_g,
      fat_g: b.fat_g, fiber_g: b.fiber_g, sugar_g: b.sugar_g, salt_g: b.salt_g, serving_size: b.portions[0]?.g ?? null, serving_label: b.portions[0]?.de ?? null,
      portions: b.portions.map((p) => ({ label: p.de, g: p.g })), source: "bls", source_ref: c, source_retrieved_at: new Date().toISOString() };
  })), "Lebensmittel");
  const recipe = crypto.randomUUID();
  must(await admin.from("recipes").insert({ id: recipe, organization_id: org, name: T.chili.de, servings: 4, prep_minutes: 40, created_by: coachUserId }), "Rezept");
  must(await admin.from("recipe_ingredients").insert(CHILI.map(([c, g], i) => ({ recipe_id: recipe, organization_id: org, food_id: foodIds[c], amount: g, sort_order: i }))), "Zutaten");

  const plan = crypto.randomUUID(), version = crypto.randomUUID();
  must(await admin.from("nutrition_plans").insert({ id: plan, organization_id: org, name: T.plan.de, description: PLAN_TAG, created_by: coachUserId }), "Plan");
  must(await admin.from("nutrition_plan_versions").insert({ id: version, plan_id: plan, organization_id: org, version: 1, created_by: coachUserId }), "Version");
  const targets = {
    training: { kcal_target: 2400, protein_target_g: 150, carbs_target_g: 280, fat_target_g: 75, weekdays: [0, 2, 4] },
    rest: { kcal_target: 2100, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 75, weekdays: [1, 3, 5, 6] },
  };
  let order = 0;
  for (const [kind, meals] of Object.entries(DAYS)) {
    const dayId = crypto.randomUUID();
    must(await admin.from("nutrition_days").insert({ id: dayId, version_id: version, organization_id: org, sort_order: order++, name: T[kind].de, kind, ...targets[kind] }), "Tagestyp");
    let m = 0;
    for (const [slot, items] of meals) {
      const mealId = crypto.randomUUID();
      must(await admin.from("meals").insert({ id: mealId, day_id: dayId, organization_id: org, sort_order: m++, slot }), "Mahlzeit");
      must(await admin.from("meal_items").insert(items.map(([c, amount, alt], i) => ({
        meal_id: mealId, organization_id: org, sort_order: i, amount, alternative_group: alt ?? null,
        ...(c === "chili" ? { recipe_id: recipe } : { food_id: foodIds[c] }),
      }))), "Plan-Einträge");
    }
  }
  must(await admin.from("nutrition_plan_versions").update({ status: "published", published_at: new Date().toISOString(), effective_from: day(-7) }).eq("id", version), "Veröffentlichen");
  await admin.from("nutrition_assignments").update({ status: "completed", end_date: day(-8) }).eq("client_id", clientId).in("status", ["active", "scheduled"]);
  must(await admin.from("nutrition_assignments").insert({ organization_id: org, plan_id: plan, client_id: clientId, start_date: day(-7), assigned_by: coachUserId }), "Zuweisung");
  return plan;
}

/** Namen von Plan, Tagestypen, Rezept und Lebensmitteln auf die Aufnahmesprache umstellen; Einkaufszustand leeren. */
export async function localizeShopping(admin, { org, clientId, locale }) {
  const l = lang(locale);
  const plan = (await admin.from("nutrition_plans").select("id").eq("organization_id", org).eq("description", PLAN_TAG).maybeSingle()).data;
  if (!plan) return;
  await admin.from("nutrition_plans").update({ name: T.plan[l] }).eq("id", plan.id);
  const versions = (await admin.from("nutrition_plan_versions").select("id").eq("plan_id", plan.id)).data.map((v) => v.id);
  for (const kind of ["training", "rest"]) await admin.from("nutrition_days").update({ name: T[kind][l] }).in("version_id", versions).eq("kind", kind);
  await admin.from("recipes").update({ name: T.chili[l] }).eq("organization_id", org).in("name", Object.values(T.chili));
  const foods = (await admin.from("foods").select("id, source_ref").eq("organization_id", org).is("owner_client_id", null).eq("source", "bls").in("source_ref", CODES)).data ?? [];
  const base = Object.fromEntries(((await admin.from("base_foods").select("source_code, name_de, name_en, name_tr, portions").in("source_code", CODES)).data ?? []).map((b) => [b.source_code, b]));
  for (const f of foods) {
    const b = base[f.source_ref]; if (!b) continue;
    await admin.from("foods").update({ name: nameIn(b, l).slice(0, 160), serving_label: b.portions[0]?.[l] ?? null, portions: b.portions.map((p) => ({ label: p[l], g: p.g })) }).eq("id", f.id);
  }
  await admin.from("client_shopping_lists").delete().eq("client_id", clientId);
}
