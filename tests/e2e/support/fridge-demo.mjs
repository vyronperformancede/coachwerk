// Fiktiver Kühlschrank (nur lokal: E2E, Hilfe-Screenshots, Funktionsvideos).
// Gleiche Zutaten für das Kühlschrankbild (scripts/help/fridge-demo-image.mjs) und die Antwort des Fake-KI-Servers.
export const FRIDGE_ITEMS = [
  { de: "Eier", en: "Eggs", tr: "Yumurta", emoji: "🥚" },
  { de: "Hähnchenbrust", en: "Chicken breast", tr: "Tavuk göğsü", emoji: "🍗" },
  { de: "Paprika", en: "Bell pepper", tr: "Biber", emoji: "🫑" },
  { de: "Brokkoli", en: "Broccoli", tr: "Brokoli", emoji: "🥦" },
  { de: "Magerquark", en: "Low-fat quark", tr: "Yağsız lor", emoji: "🥛" },
  { de: "Feta", en: "Feta", tr: "Beyaz peynir", emoji: "🧀" },
  { de: "Tomaten", en: "Tomatoes", tr: "Domates", emoji: "🍅" },
  { de: "Spinat", en: "Spinach", tr: "Ispanak", emoji: "🥬" },
  { de: "Zitrone", en: "Lemon", tr: "Limon", emoji: "🍋" },
  { de: "Naturjoghurt", en: "Natural yoghurt", tr: "Sade yoğurt", emoji: "🥣" },
];

const I = (de, en, tr, amount, source) => ({ name: { de, en, tr }, amount, source });
const R = (title, minutes, ingredients, steps, kcal, p, c, f, tags, why) => ({ title, minutes, ingredients, steps, kcal, protein_g: p, carbs_g: c, fat_g: f, tags, why });

const RECIPES = [
  R({ de: "Hähnchen-Gemüse-Pfanne mit Kräuterquark", en: "Chicken and vegetable pan with herb quark", tr: "Otlu lorlu tavuklu sebze tava" }, 25,
    [I("Hähnchenbrust", "Chicken breast", "Tavuk göğsü", "180 g", "photo"), I("Paprika", "Bell pepper", "Biber", "1 Stück", "photo"), I("Brokkoli", "Broccoli", "Brokoli", "150 g", "photo"),
      I("Magerquark", "Low-fat quark", "Yağsız lor", "100 g", "photo"), I("Olivenöl", "Olive oil", "Zeytinyağı", "1 EL", "basic"), I("Salz, Pfeffer, Paprikapulver", "Salt, pepper, paprika", "Tuz, karabiber, toz biber", "", "basic")],
    { de: ["Hähnchen in Streifen schneiden, Paprika und Brokkoli klein schneiden.", "Öl in einer Pfanne erhitzen und das Hähnchen 5–6 Minuten scharf anbraten.", "Gemüse dazugeben und 6–8 Minuten mitbraten, würzen.", "Quark mit Salz, Pfeffer und etwas Zitrone verrühren und dazu servieren."],
      en: ["Cut the chicken into strips, chop the pepper and broccoli.", "Heat the oil in a pan and sear the chicken for 5–6 minutes.", "Add the vegetables, fry for another 6–8 minutes and season.", "Stir the quark with salt, pepper and a little lemon and serve alongside."],
      tr: ["Tavuğu şeritler halinde kes, biberi ve brokoliyi doğra.", "Tavada yağı ısıt ve tavuğu 5–6 dakika yüksek ateşte kızart.", "Sebzeleri ekle, 6–8 dakika daha pişir ve baharatla.", "Loru tuz, karabiber ve biraz limonla karıştırıp yanında servis et."] },
    560, 62, 22, 22, ["meat"],
    { de: "Viel Eiweiß aus Hähnchen und Quark, wenig Kohlenhydrate – passt gut zu deinem Rest.", en: "Lots of protein from chicken and quark, few carbs – a good fit for what you have left.", tr: "Tavuk ve lordan bol protein, az karbonhidrat – kalan değerlerine iyi uyar." }),
  R({ de: "Spinat-Feta-Omelett mit Tomatensalat", en: "Spinach and feta omelette with tomato salad", tr: "Ispanaklı beyaz peynirli omlet ve domates salatası" }, 15,
    [I("Eier", "Eggs", "Yumurta", "3 Stück", "photo"), I("Spinat", "Spinach", "Ispanak", "80 g", "photo"), I("Feta", "Feta", "Beyaz peynir", "40 g", "photo"), I("Tomaten", "Tomatoes", "Domates", "2 Stück", "photo"), I("Olivenöl", "Olive oil", "Zeytinyağı", "1 TL", "basic")],
    { de: ["Eier verquirlen und würzen.", "Spinat in etwas Öl zusammenfallen lassen, Eier darübergießen.", "Feta darüberbröseln und bei mittlerer Hitze stocken lassen.", "Tomaten schneiden, mit Salz und Pfeffer würzen und dazu essen."],
      en: ["Whisk and season the eggs.", "Wilt the spinach in a little oil, pour the eggs over it.", "Crumble the feta on top and let it set over medium heat.", "Slice the tomatoes, season with salt and pepper and serve alongside."],
      tr: ["Yumurtaları çırp ve baharatla.", "Ispanağı biraz yağda söndür, üzerine yumurtaları dök.", "Beyaz peyniri ufala ve orta ateşte pişmesini bekle.", "Domatesleri doğra, tuz ve karabiberle tatlandırıp yanında ye."] },
    430, 28, 9, 31, ["vegetarian"],
    { de: "Schnell und vegetarisch, aber etwas weniger Eiweiß als dein Ziel.", en: "Quick and vegetarian, but a little less protein than your target.", tr: "Hızlı ve vejetaryen, ancak hedefinden biraz daha az protein." }),
  R({ de: "Joghurt-Hähnchen-Bowl mit Reis", en: "Yoghurt chicken bowl with rice", tr: "Yoğurtlu tavuklu pilav kâsesi" }, 30,
    [I("Hähnchenbrust", "Chicken breast", "Tavuk göğsü", "150 g", "photo"), I("Naturjoghurt", "Natural yoghurt", "Sade yoğurt", "150 g", "photo"), I("Reis", "Rice", "Pirinç", "70 g (roh)", "missing"),
      I("Tomaten", "Tomatoes", "Domates", "1 Stück", "photo"), I("Zitrone", "Lemon", "Limon", "½ Stück", "photo")],
    { de: ["Reis nach Packungsangabe kochen.", "Hähnchen würfeln, mit Zitronensaft und Gewürzen marinieren und anbraten.", "Joghurt mit Salz und etwas Zitrone verrühren.", "Alles in einer Schüssel anrichten, Tomaten dazugeben."],
      en: ["Cook the rice according to the packet.", "Dice the chicken, marinate with lemon juice and spices and fry.", "Stir the yoghurt with salt and a little lemon.", "Arrange everything in a bowl and add the tomatoes."],
      tr: ["Pirinci paketteki talimata göre pişir.", "Tavuğu küp küp doğra, limon suyu ve baharatla marine edip kızart.", "Yoğurdu tuz ve biraz limonla karıştır.", "Hepsini bir kâseye koy, domatesleri ekle."] },
    690, 52, 78, 15, ["meat"],
    { de: "Ausgewogen mit mehr Kohlenhydraten – Reis müsstest du noch besorgen.", en: "Balanced with more carbs – you would still need rice.", tr: "Daha fazla karbonhidratla dengeli – pirinci henüz alman gerekir." }),
];

/** Antwort im Format der strukturierten KI-Ausgabe (Sprache der Texte = UI-Sprache). */
export function fridgeAiResponse(locale) {
  const l = ["de", "en", "tr"].includes(locale) ? locale : "de";
  const unit = (a) => (l === "de" ? a : a.replace("Stück", l === "en" ? "pcs" : "adet").replace("EL", l === "en" ? "tbsp" : "yk").replace("TL", l === "en" ? "tsp" : "tk").replace("(roh)", l === "en" ? "(raw)" : "(çiğ)"));
  return {
    is_food: true,
    ingredients: FRIDGE_ITEMS.map((i) => i[l]),
    recipes: RECIPES.map((r) => ({
      title: r.title[l], minutes: r.minutes,
      ingredients: r.ingredients.map((i) => ({ name: i.name[l], amount: unit(i.amount), source: i.source })),
      steps: r.steps[l], kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g, tags: r.tags, why: r.why[l],
    })),
  };
}
