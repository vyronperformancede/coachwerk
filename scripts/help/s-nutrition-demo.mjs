// Beispieldaten für Runde 4 Ernährung (Rezept per Link, Protein-Preis, Essen rund ums Training) bei der Demo-Selbst-Trackerin
// (Hilfe-Screenshots und Funktionsvideos); nur lokal, fiktiv. Die Rezept-Quellen sind Platzhalter-Adressen.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const weekday = () => (new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) + "T00:00:00Z").getUTCDay() + 6) % 7;

const RECIPES = {
  de: [
    { name: "Linsen-Curry mit Spinat", servings: 4, minutes: 35, kcal: 412, protein_g: 21.5, carbs_g: 52.3, fat_g: 11.8,
      ingredients: ["250 g rote Linsen", "1 Dose Kokosmilch (400 ml)", "200 g Blattspinat", "1 Zwiebel", "2 EL Currypaste", "1 EL Olivenöl"],
      steps: ["Zwiebel würfeln und im Öl glasig dünsten.", "Currypaste kurz mitrösten, Linsen und Kokosmilch mit 400 ml Wasser zugeben.", "15 Minuten köcheln lassen, dann den Spinat unterheben."] },
    { name: "Overnight Oats mit Skyr", servings: 1, minutes: 5, kcal: 455, protein_g: 31.2, carbs_g: 58.4, fat_g: 8.9,
      ingredients: ["60 g Haferflocken", "150 g Skyr", "100 ml Milch", "100 g Beeren", "1 TL Honig"],
      steps: ["Alles in ein Glas geben und verrühren.", "Über Nacht in den Kühlschrank stellen."] },
  ],
  en: [
    { name: "Lentil curry with spinach", servings: 4, minutes: 35, kcal: 412, protein_g: 21.5, carbs_g: 52.3, fat_g: 11.8,
      ingredients: ["250 g red lentils", "1 can coconut milk (400 ml)", "200 g baby spinach", "1 onion", "2 tbsp curry paste", "1 tbsp olive oil"],
      steps: ["Dice the onion and soften it in the oil.", "Briefly fry the curry paste, add lentils, coconut milk and 400 ml water.", "Simmer for 15 minutes, then stir in the spinach."] },
    { name: "Overnight oats with skyr", servings: 1, minutes: 5, kcal: 455, protein_g: 31.2, carbs_g: 58.4, fat_g: 8.9,
      ingredients: ["60 g oats", "150 g skyr", "100 ml milk", "100 g berries", "1 tsp honey"],
      steps: ["Put everything in a jar and stir.", "Leave in the fridge overnight."] },
  ],
  tr: [
    { name: "Ispanaklı mercimek köri", servings: 4, minutes: 35, kcal: 412, protein_g: 21.5, carbs_g: 52.3, fat_g: 11.8,
      ingredients: ["250 g kırmızı mercimek", "1 kutu hindistan cevizi sütü (400 ml)", "200 g ıspanak", "1 soğan", "2 yemek kaşığı köri ezmesi", "1 yemek kaşığı zeytinyağı"],
      steps: ["Soğanı doğra ve yağda pembeleştir.", "Köri ezmesini kısa kavur, mercimek, hindistan cevizi sütü ve 400 ml su ekle.", "15 dakika pişir, sonra ıspanağı karıştır."] },
    { name: "Skyr'lı gece yulafı", servings: 1, minutes: 5, kcal: 455, protein_g: 31.2, carbs_g: 58.4, fat_g: 8.9,
      ingredients: ["60 g yulaf", "150 g skyr", "100 ml süt", "100 g orman meyvesi", "1 çay kaşığı bal"],
      steps: ["Hepsini bir kavanoza koy ve karıştır.", "Bir gece buzdolabında beklet."] },
  ],
};
const PRICES = {
  de: [["Magerquark", 12, 500, 79], ["Skyr Natur", 11, 450, 129], ["Hähnchenbrust", 23, 600, 699], ["Rote Linsen", 24, 500, 189], ["Thunfisch im eigenen Saft", 25, 150, 179], ["Whey Protein", 78, 1000, 2999]],
  en: [["Low-fat quark", 12, 500, 79], ["Plain skyr", 11, 450, 129], ["Chicken breast", 23, 600, 699], ["Red lentils", 24, 500, 189], ["Tuna in brine", 25, 150, 179], ["Whey protein", 78, 1000, 2999]],
  tr: [["Yağsız lor", 12, 500, 79], ["Sade skyr", 11, 450, 129], ["Tavuk göğsü", 23, 600, 699], ["Kırmızı mercimek", 24, 500, 189], ["Ton balığı", 25, 150, 179], ["Whey protein", 78, 1000, 2999]],
};

export async function seedSNutrition(admin, { org, clientId, locale = "de" }) {
  must(await admin.from("client_imported_recipes").delete().eq("client_id", clientId), "recipes delete");
  const recipes = RECIPES[locale] ?? RECIPES.de;
  const ids = [];
  for (const [i, r] of recipes.entries()) {
    const id = randomUUID();
    ids.push(id);
    must(await admin.from("client_imported_recipes").insert({ id, organization_id: org, client_id: clientId, source_url: `https://rezepte.example/${i + 1}`, ...r,
      created_at: new Date(Date.now() - (i + 1) * 3_600_000).toISOString() }), "recipe");
  }
  must(await admin.from("client_food_prices").delete().eq("client_id", clientId), "prices delete");
  must(await admin.from("client_food_prices").insert((PRICES[locale] ?? PRICES.de).map(([name, protein_per_100, pack_g, price_cents]) => ({
    id: randomUUID(), organization_id: org, client_id: clientId, name, protein_per_100, pack_g, price_cents,
  }))), "prices");
  // Trainingszeiten: heute 18:00 (60 Min.), dazu zwei weitere Tage, damit die Karte im Tagebuch erscheint
  const wd = weekday();
  must(await admin.from("training_schedules").delete().eq("client_id", clientId), "schedule delete");
  must(await admin.from("training_schedules").insert({ client_id: clientId, organization_id: org, weekdays: [...new Set([wd, (wd + 2) % 7, (wd + 4) % 7])].sort(), start_time: "18:00", minutes: 60 }), "schedule");
  return { recipeId: ids[0] };
}
