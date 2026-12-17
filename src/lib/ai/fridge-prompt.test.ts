import { describe, expect, it } from "vitest";
import { cleanExtra, cleanIngredients, fridgeOutputSchema, fridgeSystemPrompt, fridgeUserText, normalizeFridgeOutput } from "./fridge-prompt";
import { fridgeAiResponse } from "../../../tests/e2e/support/fridge-demo.mjs";

const target = { kcal: 650, protein_g: 55, carbs_g: 60, fat_g: 22 };

describe("Kühlschrank-Rezept", () => {
  it("Demo-Antwort passt zum Schema; Sortierung nach Passung, fehlende Zutat kostet", () => {
    const out = fridgeOutputSchema.parse(fridgeAiResponse("de"));
    const r = normalizeFridgeOutput(out, target, [], 30);
    expect(r.ingredients).toHaveLength(10);
    expect(r.recipes[0].title).toBe("Hähnchen-Gemüse-Pfanne mit Kräuterquark");
    const bowl = r.recipes.find((x) => x.title.startsWith("Joghurt"))!;
    expect(bowl.missing).toBe(1);
    expect(r.recipes.every((x, i, a) => i === 0 || a[i - 1].score >= x.score)).toBe(true);
  });

  it("Wünsche: passende Rezepte zuerst", () => {
    const out = fridgeOutputSchema.parse(fridgeAiResponse("de"));
    const r = normalizeFridgeOutput(out, target, ["vegetarian"], 30);
    expect(r.recipes[0].title).toContain("Omelett");
    expect(r.recipes[0].matchesDiet).toBe(true);
    expect(r.recipes.slice(1).every((x) => !x.matchesDiet)).toBe(true);
  });

  it("verwirft Unsinn, gleicht Kalorien an Makros an, begrenzt Zeit", () => {
    const r = normalizeFridgeOutput({
      is_food: true, ingredients: ["Eier", "eier", "x", "Milch"],
      recipes: [
        { title: "Leer", minutes: 10, ingredients: [], steps: ["a"], kcal: 400, protein_g: 20, carbs_g: 30, fat_g: 10, tags: [], why: "" },
        { title: "Rührei", minutes: 50, ingredients: [{ name: "Eier", amount: "3", source: "photo" }], steps: ["braten"], kcal: 900, protein_g: 20, carbs_g: 2, fat_g: 15, tags: ["vegetarian"], why: "" },
      ],
    }, target, [], 15);
    expect(r.ingredients).toEqual(["Eier", "Milch"]);
    expect(r.recipes).toHaveLength(1);
    expect(r.recipes[0].kcal).toBe(223);
  });

  it("Schema: unbekannte Herkunft wird zu photo, Zahlen werden begrenzt", () => {
    const out = fridgeOutputSchema.parse({ is_food: true, ingredients: [], recipes: [{ title: "T", minutes: 9999, ingredients: [{ name: "A", amount: "1", source: "magic" }], steps: [], kcal: -5, protein_g: 1e9, carbs_g: 1, fat_g: 1, tags: ["meat", "x"], why: "" }] });
    expect(out.recipes[0].ingredients[0].source).toBe("photo");
    expect(out.recipes[0]).toMatchObject({ minutes: 600, kcal: 0, protein_g: 400, tags: ["meat"] });
  });

  it("Nutzertext enthält nur Ziele, Wünsche, Zeit und Zutaten; Freitext ist eingehegt", () => {
    expect(fridgeUserText(target, ["vegan"], "15", { extra: cleanExtra("Reis, <b>Linsen</b>\n") })).toBe(
      "Erkenne die Lebensmittel auf den Fotos und schlage passende Rezepte vor. Zielwerte für diese Mahlzeit: 650 kcal, 55 g Eiweiß, 60 g Kohlenhydrate, 22 g Fett. Höchstzeit: 15 Minuten. Wünsche: vegan. Außerdem vorhanden (von der Person eingetippt; source = added): <zutaten>Reis, b Linsen /b</zutaten>");
    expect(fridgeUserText({ kcal: null, protein_g: null, carbs_g: null, fat_g: null }, [], "30", { ingredients: ["Eier", "Feta"] }))
      .toContain("Keine Zielwerte hinterlegt. Höchstzeit: 30 Minuten. Vorhandene Zutaten");
    expect(cleanIngredients(["  Feta ", "feta", "a", "Eier;Speck"])).toEqual(["Feta", "Eier Speck"]);
  });

  it("Systemprompt in der UI-Sprache", () => {
    expect(fridgeSystemPrompt("tr")).toContain("auf Türkçe");
    expect(fridgeSystemPrompt("xx")).toContain("auf Deutsch");
  });
});
