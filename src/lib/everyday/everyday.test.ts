import { describe, expect, it } from "vitest";
import type { DayData } from "@/lib/insights/patterns";
import { compareExperiment, dueSnackSlot, sleepSummary, snacksFor } from "./everyday";

const day = (date: string, p: Partial<DayData> = {}): DayData => ({ date, mood: null, energy: null, sleep: null, sleepMin: null, kcal: null, protein: null, volume: null, trained: false, waterMl: null, ...p });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));

describe("Schlaf", () => {
  it("kurze Nächte und unregelmäßiger Schlaf", () => {
    const ds = dates("2026-12-01", 14).map((d, i) => day(d, { sleepMin: i % 2 ? 300 : 480, sleep: 2 }));
    const s = sleepSummary(ds);
    expect(s.avgMin).toBe(390);
    expect(s.tips).toEqual(expect.arrayContaining(["short", "irregular", "lowQuality"]));
  });
  it("ohne Daten keine Hinweise", () => {
    expect(sleepSummary(dates("2026-12-01", 14).map((d) => day(d))).tips).toEqual([]);
  });
});

describe("Bewegungs-Snacks", () => {
  const s = { enabled: true, from_hour: 9, to_hour: 17, every_min: 60, weekdays_only: true };
  it("fällig zur vollen Stunde nach Arbeitsbeginn", () => {
    expect(dueSnackSlot(s, 2, 10, 5)).toBe(1);
    expect(dueSnackSlot(s, 2, 10, 20)).toBeNull();
    expect(dueSnackSlot(s, 2, 9, 5)).toBeNull();
    expect(dueSnackSlot(s, 2, 17, 0)).toBeNull();
    expect(dueSnackSlot(s, 6, 10, 0)).toBeNull();
    expect(dueSnackSlot({ ...s, weekdays_only: false }, 6, 10, 0)).toBe(1);
  });
  it("zwei verschiedene Übungen je Takt", () => {
    const [a, b] = snacksFor("2026-12-18", 3);
    expect(a).not.toBe(b);
  });
});

describe("Selbstversuch", () => {
  it("vergleicht Versuch und Tage davor", () => {
    const ds = dates("2026-11-27", 14).map((d, i) => day(d, { energy: i < 7 ? 3 : 4 }));
    const r = compareExperiment(ds, [], "energy", "2026-12-04", 7, "2026-12-20");
    expect(r.base).toEqual({ avg: 3, n: 7 });
    expect(r.test).toEqual({ avg: 4, n: 7 });
    expect(r.verdict).toBe("better");
  });
  it("läuft noch und zu wenig Daten", () => {
    const ds = dates("2026-11-27", 14).map((d) => day(d, { energy: 3 }));
    expect(compareExperiment(ds, [], "energy", "2026-12-04", 14, "2026-12-08").verdict).toBe("running");
    expect(compareExperiment(dates("2026-11-27", 14).map((d) => day(d)), [], "mood", "2026-12-04", 7, "2026-12-20").verdict).toBe("tooFew");
  });
  it("Gewicht ist neutral", () => {
    const w = dates("2026-11-27", 14).map((d, i) => ({ date: d, kg: i < 7 ? 80 : 76 }));
    expect(compareExperiment([], w, "weight", "2026-12-04", 7, "2026-12-20").verdict).toBe("changed");
  });
});
