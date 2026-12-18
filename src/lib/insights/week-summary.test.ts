import { describe, expect, it } from "vitest";
import { weekSummary } from "./week-summary";
import type { DayData } from "./patterns";

const day = (i: number, o: Partial<DayData> = {}): DayData => ({
  date: `2026-12-${String(i).padStart(2, "0")}`, mood: null, energy: null, sleep: null, sleepMin: null, kcal: null, protein: null, volume: null, trained: false, waterMl: null, ...o,
});

describe("Check-in-Vorschau", () => {
  it("fasst die letzten 7 Tage zusammen", () => {
    const days = Array.from({ length: 14 }, (_, k) => day(k + 1, k >= 7 ? { kcal: 2000 + k, protein: 120, trained: k % 2 === 0, sleep: 4, mood: 3, energy: 5 } : { trained: true }));
    const s = weekSummary(days, [{ date: "2026-12-05", kg: 80 }, { date: "2026-12-10", kg: 79.6 }, { date: "2026-12-14", kg: 79.2 }]);
    expect(s.trainings).toBe(3);
    expect(s.loggedDays).toBe(7);
    expect(s.avgKcal).toBe(2010);
    expect(s.avgProtein).toBe(120);
    expect(s.weightChange).toBe(-0.8);
    expect(s.avgSleep).toBe(4);
  });
  it("ohne Daten: Nullwerte", () => {
    const s = weekSummary([day(1)], []);
    expect(s).toMatchObject({ trainings: 0, loggedDays: 0, avgKcal: null, weightChange: null, avgMood: null });
  });
});
