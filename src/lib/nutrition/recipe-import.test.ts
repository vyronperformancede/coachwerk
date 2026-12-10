import { describe, expect, it } from "vitest";
import { durationMinutes, parseRecipeJsonLd } from "./recipe-import";

const sample = {
  "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, {
    "@type": "Recipe", name: "Linsen-<b>Curry</b>", description: "Würzig", recipeYield: ["4 Portionen"], totalTime: "PT45M",
    recipeIngredient: ["200 g rote Linsen", "1 Dose Kokosmilch"], keywords: "vegan, schnell",
    recipeInstructions: [{ "@type": "HowToSection", itemListElement: [{ "@type": "HowToStep", text: "Linsen waschen." }, { "@type": "HowToStep", text: "Kochen." }] }],
    nutrition: { calories: "999 kcal" },
  }],
};

describe("Rezeptimport (schema.org)", () => {
  it("liest Name, Portionen, Zeit, Zutaten, Schritte – ohne Nährwerte der Quelle", () => {
    const r = parseRecipeJsonLd(`<script type="application/ld+json">${JSON.stringify(sample)}</script>`);
    expect(r).toEqual({
      name: "Linsen- Curry", description: "Würzig", instructions: "1. Linsen waschen.\n2. Kochen.", servings: 4, prep_minutes: 45,
      tags: ["vegan", "schnell"], ingredients: ["200 g rote Linsen", "1 Dose Kokosmilch"],
    });
    expect(JSON.stringify(r)).not.toContain("999");
  });
  it("Fehler bei ungültigem JSON oder ohne Rezept", () => {
    expect(parseRecipeJsonLd("{x")).toEqual({ error: "recipeImport.errors.json" });
    expect(parseRecipeJsonLd(JSON.stringify({ "@type": "Article", name: "x" }))).toEqual({ error: "recipeImport.errors.noRecipe" });
  });
  it("Dauer", () => {
    expect(durationMinutes("PT1H30M")).toBe(90);
    expect(durationMinutes("P2D")).toBeNull();
    expect(durationMinutes("abc")).toBeNull();
  });
});
