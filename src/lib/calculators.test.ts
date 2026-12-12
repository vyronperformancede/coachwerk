import { describe, expect, it } from "vitest";
import { bmrMifflinStJeor, bodyFatCategory, bodyFatNavy, calorieNeeds, macroSplit, parseInput } from "./calculators";

describe("Fitness-Rechner", () => {
  it("liest Eingaben mit Komma und prüft Bereiche", () => {
    expect(parseInput("72,5", "weightKg")).toBe(72.5);
    expect(parseInput("", "weightKg")).toBeNull();
    expect(parseInput("17", "age")).toBeNull();
    expect(parseInput("abc", "heightCm")).toBeNull();
  });

  it("berechnet den Grundumsatz nach Mifflin-St Jeor", () => {
    // 10·80 + 6,25·180 − 5·30 + 5 = 1780
    expect(bmrMifflinStJeor({ sex: "male", age: 30, heightCm: 180, weightKg: 80 })).toBe(1780);
    // 10·60 + 6,25·165 − 5·30 − 161 = 1320,25
    expect(bmrMifflinStJeor({ sex: "female", age: 30, heightCm: 165, weightKg: 60 })).toBeCloseTo(1320.25);
  });

  it("leitet Gesamtumsatz und Ziele ab, Abnehmen nie unter dem Grundumsatz", () => {
    const r = calorieNeeds({ sex: "male", age: 30, heightCm: 180, weightKg: 80, activity: "moderate" });
    expect(r.bmr).toBe(1780);
    expect(r.tdee).toBe(2760); // 1780 · 1,55 = 2759
    expect(r.targets).toEqual({ lose: 2350, maintain: 2760, gain: 3030 });
    const low = calorieNeeds({ sex: "female", age: 60, heightCm: 150, weightKg: 45, activity: "sedentary" });
    expect(low.targets.lose).toBeGreaterThanOrEqual(low.bmr);
  });

  it("verteilt Makros: Protein je kg, Fett in Prozent, Rest Kohlenhydrate", () => {
    const m = macroSplit({ kcal: 2500, weightKg: 80, proteinPerKg: 2, fatPercent: 25 });
    expect(m.protein).toBe(160);
    expect(m.fat).toBe(69); // 625 kcal / 9
    expect(m.carbs).toBe(310); // (2500 − 640 − 621) / 4 = 309,75
    expect(m.percent.protein + m.percent.fat + m.percent.carbs).toBeGreaterThanOrEqual(99);
    expect(m.carbsCapped).toBe(false);
    const capped = macroSplit({ kcal: 1000, weightKg: 150, proteinPerKg: 2.4, fatPercent: 40 });
    expect(capped.carbs).toBe(0);
    expect(capped.carbsCapped).toBe(true);
  });

  it("schätzt Körperfett nach der Navy-Methode", () => {
    const man = bodyFatNavy({ sex: "male", heightCm: 180, neckCm: 38, waistCm: 85, weightKg: 80 });
    expect(man?.percent).toBeCloseTo(15.9, 0);
    expect(man?.category).toBe("fitness");
    expect(man!.fatMassKg! + man!.leanMassKg!).toBeCloseTo(80, 5);
    const woman = bodyFatNavy({ sex: "female", heightCm: 165, neckCm: 32, waistCm: 72, hipCm: 98 });
    expect(woman?.percent).toBeGreaterThan(20);
    expect(woman?.percent).toBeLessThan(32);
    expect(woman?.fatMassKg).toBeNull();
    expect(bodyFatNavy({ sex: "female", heightCm: 165, neckCm: 32, waistCm: 72 })).toBeNull();
    expect(bodyFatNavy({ sex: "male", heightCm: 180, neckCm: 40, waistCm: 40 })).toBeNull();
  });

  it("ordnet Kategorien nach ACE zu", () => {
    expect(bodyFatCategory("male", 4)).toBe("essential");
    expect(bodyFatCategory("male", 12)).toBe("athletes");
    expect(bodyFatCategory("female", 24)).toBe("fitness");
    expect(bodyFatCategory("female", 40)).toBe("high");
  });
});
