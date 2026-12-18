import { describe, expect, it } from "vitest";
import { labelLooksComplete, parseNutritionLabel } from "./label-ocr";

describe("Nährwert-Etikett lesen", () => {
  it("deutsches Etikett mit zwei Spalten", () => {
    const v = parseNutritionLabel(`Nährwerte pro 100 g pro Portion (30 g)
Energie 1580 kJ / 377 kcal 474 kJ / 113 kcal
Fett 6,8 g 2,0 g
davon gesättigte Fettsäuren 1,2 g 0,4 g
Kohlenhydrate 58 g 17 g
davon Zucker 1,1 g 0,3 g
Ballaststoffe 10 g 3,0 g
Eiweiß 14 g 4,2 g
Salz 0,02 g <0,01 g`);
    expect(v).toEqual({ kcal: 377, fat_g: 6.8, carbs_g: 58, sugar_g: 1.1, fiber_g: 10, protein_g: 14, salt_g: 0.02 });
    expect(labelLooksComplete(v)).toBe(true);
  });
  it("englisch, nur kJ und türkisch", () => {
    const en = parseNutritionLabel("Energy 400kJ\nFat 0.5g\nof which saturates 0.1g\nCarbohydrate 2g\nof which sugars 2g\nProtein 18g\nSalt 0.1g");
    expect(en).toMatchObject({ kcal: 96, fat_g: 0.5, carbs_g: 2, sugar_g: 2, protein_g: 18, salt_g: 0.1 });
    const tr = parseNutritionLabel("Enerji 250 kcal\nYağ 9 g\nDoymuş yağ 5 g\nKarbonhidrat 30 g\nŞekerler 20 g\nProtein 10 g\nTuz 0,3 g");
    expect(tr).toMatchObject({ kcal: 250, fat_g: 9, carbs_g: 30, sugar_g: 20, protein_g: 10, salt_g: 0.3 });
  });
  it("leerer Text ergibt nichts", () => {
    expect(labelLooksComplete(parseNutritionLabel("Zutaten: Hafer"))).toBe(false);
  });
});
