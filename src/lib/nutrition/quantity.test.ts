import { describe, expect, it } from "vitest";
import { defaultQuantity, parseAmount, quantityToAmount } from "./quantity";
import type { FoodRef, RecipeRef } from "./plan";

const oats: FoodRef = { kind: "food", id: "f1", name: "Haferflocken", brand: null, unit: "g", serving_size: null, source: "own",
  per100: { kcal: 371, protein_g: 13.5, carbs_g: 58.7, fat_g: 7, fiber_g: 10 } as FoodRef["per100"] };
const bar: FoodRef = { ...oats, id: "f2", name: "Riegel", serving_size: 45 };
const recipe: RecipeRef = { kind: "recipe", id: "r1", name: "Bowl", servings: 2, ingredients: [],
  perServing: { kcal: 500, protein_g: 30, carbs_g: 50, fat_g: 15, fiber_g: 5 } };

describe("Mengeneingabe", () => {
  it("schlägt sinnvolle Standardmengen vor", () => {
    expect(defaultQuantity(oats)).toEqual({ mode: "base", value: 100 });
    expect(defaultQuantity(bar)).toEqual({ mode: "base", value: 45 });
    expect(defaultQuantity(recipe)).toEqual({ mode: "serving", value: 1 });
  });
  it("liest Komma und Punkt, lehnt Unsinn ab", () => {
    expect(parseAmount("80")).toBe(80);
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount(" 0.5 ")).toBe(0.5);
    for (const bad of ["", "0", "-5", "abc", "1,2,3", "1e3"]) expect(parseAmount(bad)).toBeNull();
  });
  it("rechnet Portionen in g/ml um und begrenzt die Menge", () => {
    expect(quantityToAmount(oats, 80, "base")).toBe(80);
    expect(quantityToAmount(bar, 2, "serving")).toBe(90);
    expect(quantityToAmount(oats, 2, "serving")).toBeNull();
    expect(quantityToAmount(recipe, 1.5, "serving")).toBe(1.5);
    expect(quantityToAmount(oats, 20000, "base")).toBeNull();
    expect(quantityToAmount(oats, null, "base")).toBeNull();
  });
});
