import { describe, expect, it } from "vitest";
import { nutrientsFor, recipeNutrients, shoppingList, sumNutrients } from "./calc";
import { mapOffProduct, rankByCountry } from "./open-food-facts";

// Synthetische Testwerte – keine realen Produktdaten.
const food = { kcal: 200, protein_g: 10, carbs_g: 30, fat_g: 4, fiber_g: null };

describe("Nährwertberechnung", () => {
  it("skaliert pro 100 g und lässt Unbekanntes unbekannt", () => {
    expect(nutrientsFor(food, 150)).toEqual({ kcal: 300, protein_g: 15, carbs_g: 45, fat_g: 6, fiber_g: null });
  });
  it("summiert und markiert unvollständige Summen", () => {
    const t = sumNutrients([nutrientsFor(food, 100), nutrientsFor({ ...food, fiber_g: 5 }, 100)]);
    expect(t.values.kcal).toBe(400);
    expect(t.values.fiber_g).toBe(5);
    expect(t.incomplete.fiber_g).toBe(true);
    expect(t.incomplete.kcal).toBe(false);
  });
  it("berechnet Rezepte pro Portion", () => {
    const r = recipeNutrients([{ amount: 200, food }, { amount: 100, food: { kcal: 100, protein_g: 20, carbs_g: 0, fat_g: 1, fiber_g: 0 } }], 2);
    expect(r.perServing.values.kcal).toBe(250);
    expect(r.perServing.values.protein_g).toBe(20);
    expect(r.weight).toBe(300);
  });
  it("erstellt Einkaufslisten über Wochentage, Rezepte und Alternativen", () => {
    const a = { id: "a", name: "A", unit: "g" }, b = { id: "b", name: "B", unit: "g" };
    const list = shoppingList([{
      weekdays: [0, 2, 4],
      meals: [{ items: [
        { food: a, amount: 100, alternative_group: 1 },
        { food: b, amount: 50, alternative_group: 1 },
        { recipe: { servings: 2, ingredients: [{ amount: 200, food: b }] }, amount: 1, alternative_group: null },
      ] }],
    }]);
    expect(list).toEqual([{ foodId: "a", name: "A", unit: "g", amount: 300 }, { foodId: "b", name: "B", unit: "g", amount: 300 }]);
  });
});

describe("Open-Food-Facts-Mapping", () => {
  it("übernimmt nur vorhandene Werte und rechnet kJ nur ersatzweise um", () => {
    const f = mapOffProduct({ code: "0000000000017", product_name: "Testprodukt", brands: "Marke X, Marke Y", nutriments: { "energy-kj_100g": 418.4, proteins_100g: "3,5" }, quantity: "500 ml" });
    expect(f).toMatchObject({ barcode: "0000000000017", name: "Testprodukt", brand: "Marke X", unit: "ml", kcal: 100, protein_g: 3.5, fat_g: null, carbs_g: null });
  });
  it("verwirft unbrauchbare Datensätze", () => {
    expect(mapOffProduct({ code: "abc", product_name: "x" })).toBeNull();
    expect(mapOffProduct({ code: "12345678" })).toBeNull();
    expect(mapOffProduct({ code: "12345678", product_name: "x", nutriments: { "energy-kcal_100g": 99999 } })!.kcal).toBeNull();
  });
  it("wählt den Produktnamen passend zur Sprache", () => {
    const raw = { code: "12345678", product_name: "Original", product_name_de: "Deutsch", product_name_en: "English", product_name_tr: "Türkçe" };
    expect(mapOffProduct(raw)!.name).toBe("Deutsch");
    expect(mapOffProduct(raw, undefined, "en")!.name).toBe("English");
    expect(mapOffProduct(raw, undefined, "tr")!.name).toBe("Türkçe");
    // Fehlt der Name in der Sprache, gilt der Hauptname, dann andere Sprachen
    expect(mapOffProduct({ code: "12345678", product_name: "Ana ad", product_name_de: "Deutsch" }, undefined, "tr")!.name).toBe("Ana ad");
    expect(mapOffProduct({ code: "12345678", product_name_de: "Deutsch" }, undefined, "tr")!.name).toBe("Deutsch");
  });
  it("zeigt Produkte aus dem Sprachraum zuerst, sonst unveränderte Reihenfolge", () => {
    const items = [
      { raw: { countries_tags: ["en:germany"] }, item: "a" },
      { raw: { countries_tags: ["en:turkey"] }, item: "b" },
      { raw: {}, item: "c" },
      { raw: { countries_tags: ["en:turkey", "en:germany"] }, item: "d" },
    ];
    expect(rankByCountry(items, "tr")).toEqual(["b", "d", "a", "c"]);
    expect(rankByCountry(items, "de")).toEqual(["a", "d", "b", "c"]);
    expect(rankByCountry(items, "en")).toEqual(["a", "b", "c", "d"]);
  });
});
