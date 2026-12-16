// Fiktive Speisekarte „Bistro Lindenhof“ (nur lokal: E2E, Hilfe-Screenshots, Funktionsvideos).
// Gleiche Gerichte für das Kartenbild (scripts/help/menu-demo-image.mjs) und die Antwort des Fake-KI-Servers.
const D = (de, en, tr, price, kcal, p, c, f, conf, tags, reason, tweak = null) => ({ name: { de, en, tr }, price, kcal, protein_g: p, carbs_g: c, fat_g: f, confidence: conf, tags, reason, tweak });

export const MENU_TITLE = { de: "Bistro Lindenhof", en: "Bistro Lindenhof", tr: "Bistro Lindenhof" };
export const MENU_SECTIONS = { de: ["Hauptgerichte", "Bowls & Salate"], en: ["Main courses", "Bowls & salads"], tr: ["Ana yemekler", "Kâseler ve salatalar"] };

export const MENU_DISHES = [
  D("Hähnchenbrust vom Grill mit Ofengemüse und Kräuterquark", "Grilled chicken breast with roast vegetables and herb quark", "Fırın sebzeli ve otlu lorlu ızgara tavuk göğsü", "14,90 €", 620, 58, 32, 26, "high", ["meat"],
    { de: "Mageres Hähnchen und Quark liefern viel Eiweiß, das Ofengemüse ist mit etwas Öl zubereitet.", en: "Lean chicken and quark provide lots of protein; the vegetables are roasted with some oil.", tr: "Yağsız tavuk ve lor bolca protein sağlar, sebzeler biraz yağla fırınlanmıştır." },
    { de: "Kräuterquark statt Sauce Hollandaise nehmen.", en: "Choose the herb quark instead of hollandaise.", tr: "Hollandez sos yerine otlu loru seç." }),
  D("Lachsfilet auf Blattspinat mit Salzkartoffeln", "Salmon fillet on spinach with boiled potatoes", "Ispanak üzerinde haşlanmış patatesli somon fileto", "18,50 €", 690, 45, 48, 32, "medium", ["fish"],
    { de: "Lachs bringt Eiweiß und Omega-3-Fett, Kartoffeln die Kohlenhydrate.", en: "Salmon brings protein and omega-3 fat, the potatoes the carbs.", tr: "Somon protein ve omega-3 yağı, patates ise karbonhidrat sağlar." }),
  D("Rindersteak (250 g) mit grünen Bohnen", "Beef steak (250 g) with green beans", "Taze fasulyeli dana biftek (250 g)", "24,90 €", 640, 62, 14, 38, "medium", ["meat"],
    { de: "Sehr eiweißreich und fast ohne Beilage, das Fett kommt vor allem aus Steak und Butter.", en: "Very high in protein with hardly any side; the fat mainly comes from the steak and butter.", tr: "Çok yüksek proteinli ve neredeyse garnitürsüz; yağ çoğunlukla biftek ve tereyağından gelir." },
    { de: "Kräuterbutter weglassen spart rund 100 kcal.", en: "Skipping the herb butter saves about 100 kcal.", tr: "Otlu tereyağını almamak yaklaşık 100 kcal kazandırır." }),
  D("Caesar Salad mit gegrilltem Hähnchen", "Caesar salad with grilled chicken", "Izgara tavuklu Sezar salata", "13,90 €", 640, 42, 22, 42, "medium", ["meat"],
    { de: "Hähnchen liefert Eiweiß, Dressing, Parmesan und Croûtons viel Fett.", en: "The chicken provides protein; dressing, parmesan and croutons add a lot of fat.", tr: "Tavuk protein sağlar; sos, parmesan ve kruton çok yağ ekler." },
    { de: "Dressing separat bestellen.", en: "Ask for the dressing on the side.", tr: "Sosu ayrı iste." }),
  D("Falafel-Bowl mit Hummus, Quinoa und Granatapfel", "Falafel bowl with hummus, quinoa and pomegranate", "Humus, kinoa ve narlı falafel kâsesi", "13,50 €", 780, 26, 86, 34, "medium", ["vegan", "vegetarian"],
    { de: "Frittierte Falafel und Hummus bringen Fett, Quinoa und Kichererbsen viele Kohlenhydrate.", en: "Fried falafel and hummus add fat; quinoa and chickpeas bring lots of carbs.", tr: "Kızarmış falafel ve humus yağ ekler; kinoa ve nohut bolca karbonhidrat getirir." }),
  D("Gemüsecurry mit Tofu und Basmatireis", "Vegetable curry with tofu and basmati rice", "Tofulu sebze köri ve basmati pilavı", "13,90 €", 720, 28, 92, 24, "low", ["vegan", "vegetarian"],
    { de: "Reis und Kokosmilch machen den Großteil der Kalorien aus, Tofu liefert Eiweiß.", en: "Rice and coconut milk make up most of the calories; tofu provides protein.", tr: "Kalorinin çoğu pirinç ve hindistan cevizi sütünden gelir; tofu protein sağlar." },
    { de: "Halbe Portion Reis bestellen.", en: "Ask for half a portion of rice.", tr: "Pilavın yarım porsiyonunu iste." }),
  D("Spaghetti Carbonara", "Spaghetti carbonara", "Spagetti karbonara", "12,90 €", 980, 36, 105, 44, "medium", ["meat"],
    { de: "Große Nudelportion mit Speck, Ei und Käse – viele Kohlenhydrate und Fett.", en: "Large pasta portion with bacon, egg and cheese – lots of carbs and fat.", tr: "Pastırma, yumurta ve peynirli büyük makarna porsiyonu – bol karbonhidrat ve yağ." }),
  D("Schnitzel Wiener Art mit Bratkartoffeln", "Breaded pork schnitzel with fried potatoes", "Kızarmış patatesli pane şnitzel", "16,90 €", 1150, 48, 85, 64, "medium", ["meat"],
    { de: "Panade und Bratkartoffeln saugen viel Fett auf.", en: "The breading and fried potatoes soak up a lot of fat.", tr: "Pane ve kızarmış patates çok yağ çeker." },
    { de: "Salat statt Bratkartoffeln wählen.", en: "Choose a side salad instead of fried potatoes.", tr: "Kızarmış patates yerine salata seç." }),
  D("Rinderburger mit Pommes frites", "Beef burger with fries", "Patates kızartmalı dana burger", "15,90 €", 1250, 52, 98, 68, "medium", ["meat"],
    { de: "Burger mit Käse und Sauce plus frittierte Pommes – sehr kalorienreich.", en: "Burger with cheese and sauce plus deep-fried fries – very high in calories.", tr: "Peynirli ve soslu burger artı kızarmış patates – çok kalorili." }),
];

/** Antwort im Format der strukturierten KI-Ausgabe (Sprache der Texte = UI-Sprache, Gerichtnamen wie auf der Karte). */
export function menuAiResponse(locale) {
  const l = ["de", "en", "tr"].includes(locale) ? locale : "de";
  return {
    is_menu: true,
    dishes: MENU_DISHES.map((d) => ({
      name: d.name[l], price_text: d.price, kcal: d.kcal, protein_g: d.protein_g, carbs_g: d.carbs_g, fat_g: d.fat_g,
      confidence: d.confidence, tags: d.tags, reason: d.reason[l], tweak: d.tweak ? d.tweak[l] : null,
    })),
  };
}
