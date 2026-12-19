import { describe, expect, it } from "vitest";
import { estimatePerServing, parseIngredientLine, recipeFromHtml } from "./recipe-link";

describe("Rezept per Link", () => {
  it("liest JSON-LD aus HTML, ohne Nährwerte der Quelle", () => {
    const ld = { "@context": "https://schema.org", "@type": "Recipe", name: "Linsen-Curry", recipeYield: "4", totalTime: "PT30M",
      recipeIngredient: ["200 g rote Linsen", "1 EL Öl"], recipeInstructions: [{ "@type": "HowToStep", text: "Kochen." }], nutrition: { calories: "999 kcal" } };
    const html = `<html><script type="application/ld+json">{"@type":"WebSite"}</script><script type="application/ld+json">${JSON.stringify(ld)}</script></html>`;
    expect(recipeFromHtml(html)).toEqual({ name: "Linsen-Curry", servings: 4, minutes: 30, ingredients: ["200 g rote Linsen", "1 EL Öl"], steps: ["Kochen."] });
    expect(recipeFromHtml("<html>kein Rezept</html>")).toBeNull();
  });
  it("liest Mengen und Einheiten", () => {
    expect(parseIngredientLine("200 g rote Linsen")).toEqual({ grams: 200, pieces: null, name: "rote linsen" });
    expect(parseIngredientLine("1 ½ EL Olivenöl")).toEqual({ grams: 22.5, pieces: null, name: "olivenöl" });
    expect(parseIngredientLine("0,5 l Milch (3,5 %)")).toEqual({ grams: 500, pieces: null, name: "milch" });
    expect(parseIngredientLine("2 Zwiebeln, gewürfelt")).toEqual({ grams: null, pieces: 2, name: "zwiebeln" });
    expect(parseIngredientLine("Salz und Pfeffer")).toEqual({ grams: null, pieces: null, name: "salz und pfeffer" });
    expect(parseIngredientLine("2 tbsp olive oil")).toEqual({ grams: 30, pieces: null, name: "olive oil" });
  });
  it("schätzt Nährwerte je Portion", () => {
    const e = estimatePerServing([
      { grams: 200, per100: { kcal: 350, protein_g: 24, carbs_g: 50, fat_g: 2 } },
      { grams: 10, per100: { kcal: 900, protein_g: 0, carbs_g: 0, fat_g: 100 } },
      { grams: null, per100: null },
    ], 2);
    expect(e).toEqual({ kcal: 395, protein_g: 24, carbs_g: 50, fat_g: 7, matched: 2, total: 3 });
  });
});
