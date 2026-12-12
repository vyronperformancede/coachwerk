import { describe, expect, it } from "vitest";
import { analyzeWeek, roundShares, type WeekLogRow } from "./week-analysis";

const dates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
const row = (d: string, name: string, food: string | null, kcal: number, p: number, c: number, f: number, amount = 100, unit = "g"): WeekLogRow =>
  ({ log_date: d, name, food_id: food, recipe_id: null, amount, unit, kcal, protein_g: p, carbs_g: c, fat_g: f, fiber_g: 2 });
const noGoals = dates.map(() => ({ kcal: null, protein_g: null, fiber_g: null, water_ml: null }));

describe("roundShares", () => {
  it("ergibt immer 100", () => {
    expect(roundShares([1, 1, 1]).reduce((s, v) => s + v, 0)).toBe(100);
    expect(roundShares([0, 0, 0])).toEqual([0, 0, 0]);
    expect(roundShares([400, 400, 900])).toEqual([24, 23, 53]);
  });
});

describe("analyzeWeek", () => {
  const logs = [
    row(dates[0], "Haferflocken", "oats", 370, 13, 59, 7),
    row(dates[0], "Skyr", "skyr", 120, 22, 8, 0, 2, "serving"),
    row(dates[1], "Haferflocken", "oats", 370, 13, 59, 7),
    row(dates[1], "Apfel", null, 50, 0, 12, 0),
  ];
  const foods = new Map([
    ["oats", { sugar_g: 1, salt_g: 0.02, serving_size: 40 }],
    ["skyr", { sugar_g: 4, salt_g: 0.1, serving_size: 150 }],
  ]);

  it("mittelt nur über Tage mit Einträgen und zählt fehlende Angaben", () => {
    const a = analyzeWeek({ dates, logs, foods, water: [{ log_date: dates[0], ml: 2000 }, { log_date: dates[1], ml: 3000 }], goals: noGoals, bodyWeightKg: 80 });
    expect(a.trackedDays).toBe(2);
    expect(a.avg.kcal).toBe(455);
    expect(a.avg.protein_g).toBe(24);
    expect(a.avg.water_ml).toBe(2500);
    // Zucker: Hafer 1 g + Skyr 2×150 g → 12 g + Hafer 1 g = 14 g / 2 Tage; Apfel ohne Lebensmittel = fehlt
    expect(a.avg.sugar_g).toBe(7);
    expect(a.missing).toEqual({ sugar: 1, salt: 1 });
    expect(a.proteinPerKg).toBe(0.3);
    expect(a.topFoods).toEqual([{ name: "Haferflocken", count: 2 }]);
    expect(a.macroPct!.protein + a.macroPct!.carbs + a.macroPct!.fat).toBe(100);
    expect(a.days.map((d) => d.count)).toEqual([2, 2, 0, 0, 0, 0, 0]);
  });

  it("Ziele werden über eingetragene Tage gemittelt", () => {
    const goals = dates.map((_, i) => ({ kcal: i === 0 ? 2000 : 3000, protein_g: 150, fiber_g: null, water_ml: 3000 }));
    const a = analyzeWeek({ dates, logs, foods, water: [], goals, bodyWeightKg: null });
    expect(a.avgGoal.kcal).toBe(2500);
    expect(a.avgGoal.water_ml).toBe(3000);
    expect(a.avg.water_ml).toBeNull();
    expect(a.proteinPerKg).toBeNull();
  });

  it("leere Woche", () => {
    const a = analyzeWeek({ dates, logs: [], foods: new Map(), water: [], goals: noGoals, bodyWeightKg: 80 });
    expect(a.trackedDays).toBe(0);
    expect(a.macroPct).toBeNull();
    expect(a.avg.sugar_g).toBeNull();
    expect(a.proteinPerKg).toBeNull();
    expect(a.topFoods).toEqual([]);
  });
});
