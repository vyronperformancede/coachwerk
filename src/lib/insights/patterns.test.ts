import { describe, expect, it } from "vitest";
import { clothingProgress, detectPlateau, findPatterns, plateauCauses, weeklySlope, type DayData } from "./patterns";

const day = (date: string, p: Partial<DayData> = {}): DayData => ({ date, mood: null, energy: null, sleep: null, sleepMin: null, kcal: null, protein: null, volume: null, trained: false, waterMl: null, ...p });
const iso = (i: number) => new Date(Date.UTC(2026, 10, 2 + i)).toISOString().slice(0, 10); // ab Mo 02.11.2026

describe("findPatterns", () => {
  it("findet mehr Trainingsvolumen nach guten Nächten", () => {
    const days = [
      ...Array.from({ length: 5 }, (_, i) => day(iso(i), { sleep: 5, trained: true, volume: 6000 })),
      ...Array.from({ length: 5 }, (_, i) => day(iso(i + 7), { sleep: 2, trained: true, volume: 5000 })),
    ];
    expect(findPatterns(days)[0]).toMatchObject({ key: "sleepVolume", params: { pct: 20 } });
  });
  it("nichts bei zu wenig Daten oder kleinem Unterschied", () => {
    expect(findPatterns([day(iso(0), { sleep: 5, trained: true, volume: 6000 })])).toEqual([]);
    const flat = Array.from({ length: 10 }, (_, i) => day(iso(i), { mood: 3, trained: i % 2 === 0 }));
    expect(findPatterns(flat)).toEqual([]);
  });
  it("Wochenende: mehr Kalorien", () => {
    const days = Array.from({ length: 14 }, (_, i) => day(iso(i), { kcal: [5, 6].includes(i % 7) ? 2800 : 2000 }));
    expect(findPatterns(days).find((p) => p.key === "weekendKcal")?.params.kcal).toBe(800);
  });
});

describe("Plateau", () => {
  it("Steigung in kg pro Woche", () => {
    expect(weeklySlope([{ date: "2026-12-01", kg: 80 }, { date: "2026-12-08", kg: 79 }])).toBeCloseTo(-1);
  });
  it("erkennt ein Plateau über 14+ Tage", () => {
    const pts = [0, 5, 10, 16, 21].map((d, i) => ({ date: iso(d), kg: 80 + (i % 2 ? 0.2 : -0.1) }));
    expect(detectPlateau(pts, iso(22))).toMatchObject({ days: 21 });
    expect(detectPlateau(pts.map((p, i) => ({ ...p, kg: 80 - i * 0.6 })), iso(22))).toBeNull();
  });
  it("nennt mögliche Gründe", () => {
    const now = Array.from({ length: 14 }, (_, i) => day(iso(i), { kcal: i % 3 === 0 ? null : 2100, protein: 90, trained: i % 7 === 0, sleep: 3 }));
    const before = Array.from({ length: 28 }, (_, i) => day(iso(i), { trained: i % 7 < 3, sleep: 4 }));
    const keys = plateauCauses(now, before, { kcal: 2000, protein: 140 }).map((c) => c.key);
    expect(keys).toEqual(expect.arrayContaining(["logging", "nearGoal", "protein", "lessTraining", "sleep"]));
  });
});

it("Kleidungs-Ziel: Fortschritt", () => {
  expect(clothingProgress(90, 80, 85)).toBe(50);
  expect(clothingProgress(90, 80, 78)).toBe(100);
  expect(clothingProgress(35, 38, 36.5)).toBe(50);
  expect(clothingProgress(90, 80, null)).toBe(0);
});
