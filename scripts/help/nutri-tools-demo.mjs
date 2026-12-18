// Beispieldaten für die Ernährungs-Werkzeuge (Vorrat, Heißhunger-Protokoll, Rezept für den Kochmodus)
// für Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv.
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const PANTRY = {
  de: [["Haferflocken", 500, "g", 120], ["Reis", 1000, "g", 200], ["Thunfisch in Wasser", 3, "Dosen", 400], ["Skyr", 2, "Becher", 2], ["Eier", 6, "Stk.", 5], ["Spinat", 300, "g", -1], ["Tomaten", 4, "Stk.", 3]],
  en: [["Rolled oats", 500, "g", 120], ["Rice", 1000, "g", 200], ["Tuna in water", 3, "cans", 400], ["Skyr", 2, "pots", 2], ["Eggs", 6, "pcs", 5], ["Spinach", 300, "g", -1], ["Tomatoes", 4, "pcs", 3]],
  tr: [["Yulaf ezmesi", 500, "g", 120], ["Pirinç", 1000, "g", 200], ["Suda ton balığı", 3, "kutu", 400], ["Skyr", 2, "kase", 2], ["Yumurta", 6, "adet", 5], ["Ispanak", 300, "g", -1], ["Domates", 4, "adet", 3]],
};
const RECIPE = {
  de: { name: "Ofen-Lachs mit Kartoffeln und Brokkoli", steps: "Backofen auf 200 °C Umluft vorheizen.\nKartoffeln waschen, vierteln und mit der Hälfte des Olivenöls auf ein Blech geben. 15 Minuten backen.\nBrokkoli in Röschen teilen, Tomaten halbieren und mit dem restlichen Öl zu den Kartoffeln geben.\nLachs salzen, pfeffern und in die Mitte legen. Weitere 12 bis 15 Minuten backen.\nMit Zitrone beträufeln und sofort servieren." },
  en: { name: "Oven salmon with potatoes and broccoli", steps: "Preheat the oven to 200 °C fan.\nWash the potatoes, cut them into quarters and put them on a tray with half of the olive oil. Bake for 15 minutes.\nCut the broccoli into florets, halve the tomatoes and add them to the potatoes with the rest of the oil.\nSeason the salmon with salt and pepper and place it in the middle. Bake for another 12 to 15 minutes.\nDrizzle with lemon and serve right away." },
  tr: { name: "Fırında patates ve brokolili somon", steps: "Fırını 200 °C fanlı ayara ısıt.\nPatatesleri yıka, dörde böl ve zeytinyağının yarısıyla tepsiye koy. 15 dakika pişir.\nBrokoliyi çiçeklerine ayır, domatesleri ikiye böl ve kalan yağla patateslerin yanına ekle.\nSomonu tuzla, biberle ve ortaya yerleştir. 12 ila 15 dakika daha pişir.\nÜzerine limon gezdir ve hemen servis et." },
};
const INGREDIENTS = [["T410100", 400], ["K110132", 600], ["G312100", 400], ["G561100", 200], ["Q120000", 20]];
const CRAVINGS = [[1, 21, "sweet", 8, 3, "passed"], [2, 20, "sweet", 7, 4, "swapped"], [4, 22, "salty", 6, 2, "passed"], [5, 21, "sweet", 9, 6, "ate"], [7, 16, "sweet", 5, 2, "passed"], [9, 21, "fatty", 7, 3, "swapped"]];

/** Vorrat, Heißhunger-Einträge und ein Rezept (heute zum Abendessen eingetragen) neu anlegen. */
export async function seedNutriTools(admin, { org, clientId, locale = "de" }) {
  const lang = ["en", "tr"].includes(locale) ? locale : "de";
  must(await admin.from("pantry_items").delete().eq("client_id", clientId), "pantry clear");
  must(await admin.from("pantry_items").insert(PANTRY[lang].map(([name, quantity, unit, days]) => ({
    id: crypto.randomUUID(), organization_id: org, client_id: clientId, name, quantity, unit, best_before: berlinDay(days),
  }))), "pantry");
  must(await admin.from("craving_logs").delete().eq("client_id", clientId), "craving clear");
  must(await admin.from("craving_logs").insert(CRAVINGS.map(([ago, hour, kind, intensity, after, outcome]) => ({
    id: crypto.randomUUID(), organization_id: org, client_id: clientId, kind, intensity, after_intensity: after, outcome,
    logged_at: new Date(`${berlinDay(-ago)}T${String(hour - 1).padStart(2, "0")}:15:00Z`).toISOString(),
  }))), "cravings");
  // Rezept aus den eigenen Lebensmitteln der Trackerin
  const foods = must(await admin.from("foods").select("id, source_ref, kcal, protein_g, carbs_g, fat_g, fiber_g").eq("owner_client_id", clientId).eq("source", "bls"), "foods");
  const byRef = Object.fromEntries(foods.map((f) => [f.source_ref, f]));
  const old = must(await admin.from("recipes").select("id").eq("organization_id", org).eq("source_note", "demo-cook"), "old recipes");
  if (old.length) {
    must(await admin.from("nutrition_logs").delete().in("recipe_id", old.map((r) => r.id)), "old logs");
    must(await admin.from("recipes").delete().in("id", old.map((r) => r.id)), "old recipe");
  }
  const id = crypto.randomUUID();
  must(await admin.from("recipes").insert({ id, organization_id: org, name: RECIPE[lang].name, servings: 2, instructions: RECIPE[lang].steps, prep_minutes: 35, source_note: "demo-cook" }), "recipe");
  const ings = INGREDIENTS.filter(([c]) => byRef[c]);
  must(await admin.from("recipe_ingredients").insert(ings.map(([c, g], i) => ({ id: crypto.randomUUID(), organization_id: org, recipe_id: id, food_id: byRef[c].id, amount: g, sort_order: i }))), "ingredients");
  const per = (k) => Math.round(ings.reduce((s, [c, g]) => s + (Number(byRef[c][k] ?? 0) * g) / 100, 0) / 2 * 10) / 10;
  must(await admin.from("nutrition_logs").insert({ id: crypto.randomUUID(), organization_id: org, client_id: clientId, log_date: berlinDay(0), slot: "dinner",
    recipe_id: id, name: RECIPE[lang].name, amount: 1, unit: "serving", kcal: per("kcal"), protein_g: per("protein_g"), carbs_g: per("carbs_g"), fat_g: per("fat_g"), fiber_g: per("fiber_g") }), "recipe log");
  return id;
}
