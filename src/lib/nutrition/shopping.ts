/**
 * Einkaufsliste und Meal-Prep aus dem Ernährungsplan (oder aus dem Tagebuch, wenn kein Plan zugewiesen ist).
 * Reine Funktionen ohne Server-Zugriff: Die Seite lädt den Plan einmal, Zeitraum und Personenzahl werden im Browser
 * umgerechnet (sofort, auch offline im Supermarkt).
 */
import { z } from "zod";
import { weekdayIndex } from "@/lib/training-schedule";

export const SHOP_CATEGORIES = [
  "produce", "bakery", "grains", "dairy", "meat", "fish", "nuts", "frozen", "pantry", "oils", "sweets", "drinks", "supplements", "other",
] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

export interface ShopFood { id: string; name: string; unit: string; category: ShopCategory; portion?: { label: string; g: number } | null }
export interface ShopPlanItem { food?: ShopFood | null; recipe?: { name: string; servings: number; ingredients: { amount: number; food: ShopFood }[] } | null; amount: number; alternative_group: number | null }
export interface ShopPlanMeal { key: string; name: string; slot?: string; items: ShopPlanItem[] }
export interface ShopPlanDay { key: string; name: string; weekdays: number[]; meals: ShopPlanMeal[] }

export interface ShopItem { key: string; name: string; unit: string; amount: number; category: ShopCategory; portionHint: { count: number; label: string } | null }
export interface PrepComponent { name: string; unit: string; perBox: number; total: number; recipe: boolean }
export interface PrepMeal { key: string; meal: string; slot?: string; dayName: string; boxes: number; components: PrepComponent[] }

export const SHOP_MAX_DAYS = 14;
export const SHOP_MAX_PEOPLE = 6;
export const SHOP_MAX_EXTRAS = 50;
export const SHOP_MAX_CHECKED = 400;

const norm = (s: string) => s.toLocaleLowerCase("de")
  .replace(/ß/g, "ss").replace(/ı/g, "i")
  .normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Schlüsselwörter je Abteilung (DE/EN/TR, normalisiert). Reihenfolge zählt: Speziellere Regeln zuerst
 * (z. B. „Tiefkühl“ vor „Erbsen“, „Erdnussbutter“ vor „Butter“, „Kokosmilch“ vor „Milch“).
 */
const RULES: [ShopCategory, string[]][] = [
  // Pflanzendrinks stehen im Kühlregal bei der Milch, auch wenn „Mandel“ oder „Hafer“ im Namen steckt
  ["dairy", ["soy drink", "oat drink", "almond drink", "soya sutu", "tereyagi", "spiegelei", "ruhrei", "kokosmilch", "coconut milk", "hindistancevizi sutu", "haferdrink", "hafermilch", "oat milk", "mandeldrink", "mandelmilch", "almond milk", "sojadrink", "sojamilch", "soy milk", "badem sutu", "yulaf sutu"]],
  ["grains", ["haferbrei", "porridge", "yulaf lapasi", "gevreg", "kinoa", "reiswaffel", "maiswaffel", "rice cake", "pirinc patlagi"]],
  ["supplements", ["whey", "protein pulver", "proteinpulver", "eiweisspulver", "protein powder", "kreatin", "creatine", "bcaa", "vitamin", "magnesium", "zink", "supplement", "takviye", "kapsel", "casein"]],
  ["frozen", ["french fries", "patates kizartmasi", "tiefgefroren", "tiefkuhl", "tk ", "tk-", "frozen", "dondurulmus", "pommes", "eis ", "eiscreme", "ice cream", "dondurma", "pizza"]],
  ["drinks", ["=wasser", "=water", "=suyu", "schwarztee", "grüntee", "krautertee", "pfefferminztee", "eistee", "kapucino", "latte", "gazoz", "=kola", "su ", "maden suyu", "saft", "juice", "meyve suyu", "=cola", "limonade", "lemonade", "kaffee", "coffee", "kahve", "cappuccino", "latte macchiato", "tee", " tea", "cay", "=bier", "=beer", "bira", "=wein", "=wine", "sarap", "energy drink", "smoothie", "schorle"]],
  ["sweets", ["cocoa spread", "fruit gum", "jelibon", "crisps", "kruvasan", "schokolade", "chocolate", "cikolata", "nougat", "gummi", "fruchtgummi", "gummy", "keks", "cookie", "biscuit", "biskuvi", "kuchen", "cake", "kek", "baklava", "chips", "cips", "riegel", " bar", "bonbon", "candy", "lokum", "helva", "croissant", "muffin", "donut", "waffel"]],
  ["nuts", ["fistig", "cekirdeg", "seeds", "linseed", "erdnussbutter", "peanut butter", "fistik ezmesi", "mandelmus", "nussmus", "nuss", "nut", "mandel", "almond", "badem", "cashew", "kaju", "walnuss", "walnut", "ceviz", "haselnuss", "hazelnut", "findik", "pistazie", "pistachio", "fistik", "erdnuss", "peanut", "chiasamen", "chia", "leinsamen", "flaxseed", "keten", "sonnenblumenkerne", "kurbiskerne", "pumpkin seed", "sesam", "susam", "linsen", "lentil", "mercimek", "kichererbse", "chickpea", "nohut", "bohnen (getrocknet)", "kidneybohnen", "kidney bean", "barbunya", "hummus", "humus", "tofu", "tempeh", "edamame"]],
  ["oils", ["yagi", "ketcap", "ol ", "oil", "olivenol", "rapsol", "sonnenblumenol", "kokosol", "zeytinyagi", "yag", "ghee", "margarine", "mayonnaise", "mayo", "ketchup", "senf", "mustard", "hardal", "sauce", "sosse", "sos ", "soja sauce", "sojasauce", "soy sauce", "essig", "vinegar", "sirke", "salz", "salt", "tuz", "pfeffer", "pepper (spice)", "karabiber", "gewurz", "spice", "baharat", "paprikapulver", "zimt", "cinnamon", "tarcin", "kreuzkummel", "cumin", "kimyon", "curry", "pul biber", "brühe", "bruhe", "broth", "stock", "bouillon", "tahin", "tahini", "pesto", "dressing", "salca"]],
  ["fish", ["lachs", "salmon", "somon", "thunfisch", "tuna", "ton baligi", "kabeljau", "cod", "morina", "seelachs", "pollock", "forelle", "trout", "alabalik", "garnelen", "shrimp", "prawn", "karides", "fisch", "fish", "balik", "hering", "herring", "makrele", "mackerel", "uskumru", "sardine", "sardalya", "dorade", "cupra", "levrek", "tintenfisch", "squid", "kalamar", "muschel", "mussel", "midye"]],
  ["meat", ["domuz", "jambon", "=salam", "hahnchen", "huhn", "chicken", "tavuk", "pute", "truthahn", "turkey", "hindi", "rind", "beef", "dana", "sigir", "kalb", "veal", "schwein", "pork", "lamm", "lamb", "kuzu", "hackfleisch", "minced", "ground beef", "kiyma", "steak", "biftek", "schnitzel", "fleisch", "meat", "et ", "schinken", "ham", "salami", "wurst", "sausage", "sucuk", "sosis", "wurstchen", "bacon", "speck", "pastirma", "doner", "kofte", "frikadelle", "aufschnitt"]],
  ["dairy", ["edam", "milch", "milk", "sut", "joghurt", "jogurt", "yogurt", "yoghurt", "yogurt", "quark", "skyr", "kase", "cheese", "peynir", "gouda", "edamer", "feta", "mozzarella", "parmesan", "frischkase", "hüttenkäse", "huttenkase", "cottage", "lor", "sahne", "cream", "krema", "kaymak", "schmand", "creme fraiche", "ayran", "kefir", "butter", "tereyagi", "ei ", "eier", "egg", "yumurta", "eiweiss (flussig)", "eiklar"]],
  ["bakery", ["ekmeg", "brot", "bread", "ekmek", "brotchen", "roll", "toast", "baguette", "fladenbrot", "pide", "lavas", "simit", "knackebrot", "crispbread", "wrap", "tortilla", "bagel", "pita", "yufka"]],
  ["grains", ["=unu", "haferflocken", "oats", "oat", "yulaf", "musli", "muesli", "granola", "cornflakes", "reis", "rice", "pirinc", "pilav", "nudeln", "pasta", "spaghetti", "makarna", "couscous", "kuskus", "bulgur", "quinoa", "hirse", "millet", "mehl", "flour", "un ", "griess", "semolina", "irmik", "polenta", "buchweizen", "buckwheat", "karabugday", "gnocchi", "lasagne", "eriste", "dinkel", "spelt", "reiswaffel", "rice cake", "pirinc patlagi"]],
  ["pantry", ["dose", "konserve", "canned", "konserve", "passierte tomaten", "tomatenmark", "tomato paste", "gehackte tomaten", "kidneybohnen (dose)", "mais (dose)", "oliven", "olive", "zeytin", "gurken (glas)", "kapern", "marmelade", "konfiture", "jam", "recel", "=honig", "=honey", "bal ", "sirup", "syrup", "pekmez", "zucker", "sugar", "seker", "sussstoff", "sweetener", "backpulver", "kakao"]],
  ["produce", ["mandarin", "cherr", "kivi", "avokado", "rosine", "raisin", "apfel", "apple", "elma", "banane", "banana", "muz", "birne", "pear", "armut", "beere", "berry", "berries", "erdbeere", "strawberry", "cilek", "heidelbeere", "blueberry", "yaban mersini", "himbeere", "raspberry", "ahududu", "orange", "portakal", "mandarine", "mandalina", "zitrone", "lemon", "limon", "limette", "lime", "traube", "grape", "uzum", "ananas", "pineapple", "mango", "kiwi", "melone", "melon", "kavun", "karpuz", "pfirsich", "peach", "seftali", "kirsche", "cherry", "kiraz", "pflaume", "plum", "erik", "feige", "fig", "incir", "dattel", "date", "hurma", "granatapfel", "pomegranate", "nar", "avocado", "tomate", "tomato", "domates", "gurke", "cucumber", "salatalik", "paprika", "pepper", "biber", "zwiebel", "onion", "sogan", "knoblauch", "garlic", "sarimsak", "karotte", "mohre", "carrot", "havuc", "brokkoli", "broccoli", "brokoli", "blumenkohl", "cauliflower", "karnabahar", "zucchini", "kabak", "aubergine", "eggplant", "patlican", "spinat", "spinach", "ispanak", "salat", "lettuce", "marul", "rucola", "rocket", "roka", "kohl", "cabbage", "lahana", "champignon", "pilz", "mushroom", "mantar", "kartoffel", "potato", "patates", "susskartoffel", "sweet potato", "tatli patates", "bohnen", "beans", "fasulye", "erbsen", "peas", "bezelye", "mais", "corn", "misir", "spargel", "asparagus", "kuskonmaz", "lauch", "leek", "pirasa", "sellerie", "celery", "kereviz", "kurbis", "pumpkin", "petersilie", "parsley", "maydanoz", "dill", "dereotu", "basilikum", "basil", "feslegen", "minze", "mint", "nane", "koriander", "coriander", "kisnis", "ingwer", "ginger", "zencefil", "radieschen", "radish", "turp", "rote bete", "beetroot", "pancar", "obst", "fruit", "meyve", "gemuse", "vegetable", "sebze"]],
];

/** BLS-Hauptgruppe (erster Buchstabe des BLS-Codes) als Rückfall, wenn kein Schlüsselwort passt. */
const BLS_GROUPS: Record<string, ShopCategory> = {
  B: "bakery", C: "grains", D: "sweets", E: "grains", F: "produce", G: "produce", H: "nuts", K: "produce", M: "dairy",
  N: "drinks", P: "drinks", Q: "oils", R: "oils", S: "sweets", T: "fish", U: "meat", V: "meat", W: "meat", X: "frozen", Y: "other",
};

/** Abteilung im Supermarkt für ein Lebensmittel (Schlüsselwörter, sonst BLS-Hauptgruppe, sonst „Sonstiges“). */
export function shopCategory(name: string, source?: string | null, sourceRef?: string | null): ShopCategory {
  const n = ` ${norm(name).replace(/[^a-z0-9()% -]+/g, " ").replace(/\s+/g, " ").trim()} `;
  // Eier zuerst gesondert: „Ei“ steckt sonst in vielen Wörtern (Eis, Eiweiß, Weizen)
  if (/(^| )(ei|eier|egg|eggs|yumurta)( |$|\()/.test(n.trim()) || / ei (gekocht|roh|hart|weich)/.test(n)) return "dairy";
  for (const [cat, words] of RULES) {
    for (const w of words) {
      // „=wort“ und kurze Wörter nur als ganzes Wort, längere auch als Wortteil (z. B. „Vollkornbrot“ → „brot“)
      const whole = w.startsWith("=");
      const needle = norm(whole ? w.slice(1) : w);
      if (whole || needle.trim().length <= 3 ? n.includes(` ${needle.trim()} `) : n.includes(needle)) return cat;
    }
  }
  if (source === "bls" && sourceRef) return BLS_GROUPS[sourceRef.charAt(0).toUpperCase()] ?? "other";
  return "other";
}

/** Datumsliste für den Zeitraum (YYYY-MM-DD). */
export function periodDates(start: string, days: number): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T12:00:00Z`);
  for (let i = 0; i < days; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Wie oft gilt jeder Tagestyp im Zeitraum? Ohne zugeordnete Wochentage gilt der erste Tagestyp an jedem Tag. */
export function dayTypeCounts(days: ShopPlanDay[], dates: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  if (!days.length) return counts;
  const anyWeekdays = days.some((d) => d.weekdays.length > 0);
  for (const date of dates) {
    const wd = weekdayIndex(date);
    const day = anyWeekdays ? days.find((d) => d.weekdays.includes(wd)) : days[0];
    if (day) counts.set(day.key, (counts.get(day.key) ?? 0) + 1);
  }
  return counts;
}

/** Bei Alternativen zählt je Gruppe nur die erste Option (wie im Plan angezeigt). */
function chosenItems(items: ShopPlanItem[]): ShopPlanItem[] {
  const seen = new Set<number>();
  return items.filter((it) => {
    if (it.alternative_group == null) return true;
    if (seen.has(it.alternative_group)) return false;
    seen.add(it.alternative_group);
    return true;
  });
}

/** Menge lesbar: ab 1000 g/ml in kg/l, sonst ganze Zahlen (unter 10 mit einer Nachkommastelle). */
export function formatAmount(amount: number, unit: string, locale: string): string {
  const nf = (n: number, d: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(n);
  if ((unit === "g" || unit === "ml") && amount >= 1000) return `${nf(amount / 1000, 2)} ${unit === "g" ? "kg" : "l"}`;
  return `${nf(amount, amount < 10 ? 1 : 0)} ${unit}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Ungefähre Stückzahl („≈ 6 × 1 Stück“), wenn das Lebensmittel ein Haushaltsmaß hat und mindestens eins gebraucht wird. */
export function portionHint(amount: number, portion?: { label: string; g: number } | null): { count: number; label: string } | null {
  if (!portion || !portion.label.trim() || !(portion.g > 0)) return null;
  const count = Math.round((amount / portion.g) * 2) / 2;
  return count >= 1 && count <= 200 ? { count, label: portion.label.trim() } : null;
}

/** Einkaufsliste für einen Zeitraum: Mengen je Lebensmittel (Rezepte über ihre Zutaten), × Personen. */
export function buildShoppingItems(days: ShopPlanDay[], counts: Map<string, number>, people: number): ShopItem[] {
  const map = new Map<string, ShopItem & { portion?: ShopFood["portion"] }>();
  const add = (f: ShopFood, amount: number) => {
    if (!(amount > 0)) return;
    const cur = map.get(f.id) ?? { key: f.id, name: f.name, unit: f.unit, amount: 0, category: f.category, portionHint: null, portion: f.portion };
    cur.amount += amount;
    map.set(f.id, cur);
  };
  for (const d of days) {
    const times = (counts.get(d.key) ?? 0) * people;
    if (!times) continue;
    for (const m of d.meals) {
      for (const it of chosenItems(m.items)) {
        if (it.food) add(it.food, it.amount * times);
        else if (it.recipe) {
          const factor = it.recipe.servings > 0 ? it.amount / it.recipe.servings : 0;
          for (const ing of it.recipe.ingredients) add(ing.food, ing.amount * factor * times);
        }
      }
    }
  }
  return [...map.values()].map(({ portion, ...i }) => ({ ...i, amount: round1(i.amount), portionHint: portionHint(i.amount, portion) }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/** Einträge nach Abteilung gruppiert, in fester Reihenfolge wie im Supermarkt. */
export function groupByCategory<T extends { category: ShopCategory }>(items: T[]): { category: ShopCategory; items: T[] }[] {
  return SHOP_CATEGORIES.map((category) => ({ category, items: items.filter((i) => i.category === category) })).filter((g) => g.items.length);
}

/**
 * Meal-Prep: Je Mahlzeit und Tagestyp eine Box pro Tag im Zeitraum (× Personen). Gleiche Mahlzeiten in mehreren
 * Tagestypen mit identischem Inhalt werden zusammengefasst.
 */
export function buildMealPrep(days: ShopPlanDay[], counts: Map<string, number>, people: number): PrepMeal[] {
  const out: PrepMeal[] = [];
  const bySignature = new Map<string, PrepMeal>();
  for (const d of days) {
    const n = (counts.get(d.key) ?? 0) * people;
    if (!n) continue;
    for (const m of d.meals) {
      const components: PrepComponent[] = chosenItems(m.items).flatMap((it): PrepComponent[] => {
        if (it.food) return [{ name: it.food.name, unit: it.food.unit, perBox: round1(it.amount), total: 0, recipe: false }];
        if (it.recipe) return [{ name: it.recipe.name, unit: "serving", perBox: round1(it.amount), total: 0, recipe: true }];
        return [];
      });
      if (!components.length) continue;
      const sig = `${m.name}|${m.slot ?? ""}|${components.map((c) => `${c.name}:${c.perBox}`).join(",")}`;
      const existing = bySignature.get(sig);
      if (existing) {
        existing.boxes += n;
        existing.dayName = "";
      } else {
        const meal: PrepMeal = { key: `${d.key}:${m.key}`, meal: m.name, slot: m.slot, dayName: days.length > 1 ? d.name : "", boxes: n, components };
        bySignature.set(sig, meal);
        out.push(meal);
      }
    }
  }
  for (const meal of out) for (const c of meal.components) c.total = round1(c.perBox * meal.boxes);
  return out;
}

/** Gespeicherter Zustand der Liste (abgehakte Einträge, eigene Einträge, Zeitraum). */
export const shoppingStateSchema = z.object({
  period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period_days: z.number().int().min(1).max(SHOP_MAX_DAYS),
  people: z.number().int().min(1).max(SHOP_MAX_PEOPLE),
  checked: z.array(z.string().min(1).max(80).regex(/^[a-z0-9:-]+$/)).max(SHOP_MAX_CHECKED),
  extras: z.array(z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(80) })).max(SHOP_MAX_EXTRAS),
});
export type ShoppingState = z.infer<typeof shoppingStateSchema>;

/** Text zum Teilen (z. B. per WhatsApp an den Partner): nur offene Einträge, nach Abteilung. */
export function shoppingListText(
  groups: { title: string; lines: string[] }[], heading: string,
): string {
  return [heading, ...groups.flatMap((g) => g.lines.length ? ["", g.title, ...g.lines.map((l) => `• ${l}`)] : [])].join("\n");
}
