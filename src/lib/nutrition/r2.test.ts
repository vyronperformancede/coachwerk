import { describe, expect, it } from "vitest";
import { caffeineDay, caffeineLevel, latestDoseTime, productDuel, proteinBoosts, proteinPerMealTarget, proteinSplit, proteinWeekAverage } from "./r2";

const H = 3_600_000;

describe("productDuel", () => {
  const skyr = { name: "Skyr", amount: 150, unit: "g" as const, per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 } };
  const bar = { name: "Riegel", amount: 60, unit: "g" as const, per100: { kcal: 400, protein: 20, carbs: 40, fat: 15 } };
  it("gewinnt, wer allein in die Restmakros passt", () => {
    const r = productDuel(skyr, bar, { kcal: 150, protein: 30, carbs: 20, fat: 5 });
    expect(r.winner).toBe("a");
    expect(r.reasons).toContain("fits");
    expect(r.reasons).toContain("overKcal");
    expect(r.b.over).toEqual(["kcal", "fat"]);
  });
  it("vergleicht sonst Eiweiß je 100 kcal", () => {
    const r = productDuel(bar, skyr, null);
    expect(r.winner).toBe("b");
    expect(r.reasons).toEqual(["moreProtein"]);
    expect(r.b.proteinPer100kcal).toBeCloseTo(17.5, 0);
  });
  it("bei gleichem Profil gewinnt weniger kcal, sonst Gleichstand", () => {
    const small = { ...skyr, amount: 100 };
    expect(productDuel(skyr, small, null)).toMatchObject({ winner: "b", reasons: ["fewerKcal"] });
    expect(productDuel(skyr, { ...skyr }, null)).toMatchObject({ winner: "tie", reasons: ["sameProfile"] });
  });
});

describe("Koffein", () => {
  it("halbiert sich nach einer Halbwertszeit", () => {
    expect(caffeineLevel([{ at: 0, mg: 100 }], 5 * H, 5)).toBeCloseTo(50, 5);
    expect(caffeineLevel([{ at: 0, mg: 100 }], -1, 5)).toBe(0);
  });
  it("berechnet die späteste Tasse", () => {
    const bed = 22 * H;
    // 100 mg sollen bis 22 Uhr auf 50 mg fallen: eine Halbwertszeit vorher = 17 Uhr
    expect(latestDoseTime([], bed, 100, 5)! / H).toBeCloseTo(17, 5);
    expect(latestDoseTime([], bed, 40, 5)).toBe(bed);
    expect(latestDoseTime([{ at: 20 * H, mg: 200 }], bed, 95, 5)).toBeNull();
  });
  it("prüft Tages- und Einzelgrenzen", () => {
    const day = caffeineDay([{ at: 8 * H, mg: 250 }, { at: 14 * H, mg: 200 }], 22 * H, 5);
    expect(day).toMatchObject({ total: 450, overDay: true, overSingle: true, sleepRisk: true });
  });
});

describe("Protein-Verteilung", () => {
  it("Ziel je Mahlzeit aus dem Gewicht", () => {
    expect(proteinPerMealTarget(null)).toBe(25);
    expect(proteinPerMealTarget(80)).toBe(32);
    expect(proteinPerMealTarget(40)).toBe(20);
    expect(proteinPerMealTarget(150)).toBe(50);
  });
  it("zählt Treffer und findet die schwächste Hauptmahlzeit", () => {
    const logs = [
      { day: "d", slot: "breakfast", protein: 8 },
      { day: "d", slot: "lunch", protein: 35 },
      { day: "d", slot: "snack", protein: 4 },
      { day: "d", slot: "dinner", protein: 30.4 },
      { day: "d", slot: "snack_3", protein: 20 },
    ];
    const r = proteinSplit(logs, ["breakfast", "snack", "lunch", "snack_2", "dinner", "snack_3"], 30);
    expect(r.slots.map((s) => s.slot)).toEqual(["breakfast", "lunch", "dinner", "snack_3"]);
    expect(r.hits).toBe(2);
    expect(r.total).toBe(97);
    expect(r.weakest).toBe("breakfast");
  });
  it("Wochenschnitt je Mahlzeit", () => {
    const logs = [{ day: "a", slot: "breakfast", protein: 10 }, { day: "b", slot: "breakfast", protein: 30 }, { day: "b", slot: "snack", protein: 4 }];
    expect(proteinWeekAverage(logs, ["breakfast", "snack", "lunch"])).toEqual([{ slot: "breakfast", avg: 20 }, { slot: "lunch", avg: 0 }]);
  });
  it("schlägt eiweißreiche eigene Lebensmittel vor", () => {
    const foods = [
      { id: "1", name: "Skyr", unit: "g" as const, per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 } },
      { id: "2", name: "Nüsse", unit: "g" as const, per100: { kcal: 600, protein: 20, carbs: 10, fat: 50 } },
      { id: "3", name: "Hähnchen", unit: "g" as const, per100: { kcal: 110, protein: 23, carbs: 0, fat: 1.5 } },
    ];
    const r = proteinBoosts(foods, 20);
    expect(r.map((b) => b.id)).toEqual(["3", "1"]);
    expect(r[0]).toMatchObject({ amount: 90, protein: 21 });
    expect(proteinBoosts(foods, 0)).toEqual([]);
  });
});
