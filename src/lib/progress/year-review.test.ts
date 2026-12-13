import { describe, expect, it } from "vitest";
import { MAX_YEAR_STATS, distanceParts, isReviewSeason, parseYearStats, pickYear, toYearValues, volumeParts, yearOptions } from "./year-review";

describe("Jahresrückblick", () => {
  it("bietet laufendes Jahr und Vorjahr an, im Januar ist das Vorjahr vorausgewählt", () => {
    expect(yearOptions("2026-12-13")).toEqual({ years: [2026, 2025], defaultYear: 2026 });
    expect(yearOptions("2027-01-05")).toEqual({ years: [2027, 2026], defaultYear: 2026 });
    expect(pickYear("2025", "2026-12-13")).toBe(2025);
    expect(pickYear("2019", "2026-12-13")).toBe(2026);
    expect(pickYear(undefined, "2027-01-20")).toBe(2026);
  });

  it("Hinweis nur im Dezember und Januar", () => {
    expect(isReviewSeason("2026-12-01")).toBe(true);
    expect(isReviewSeason("2027-01-31")).toBe(true);
    expect(isReviewSeason("2027-02-01")).toBe(false);
    expect(isReviewSeason("2026-11-30")).toBe(false);
  });

  it("Auswahl: nur bekannte Werte, ohne Doppelte, höchstens sechs", () => {
    expect(parseYearStats("workouts,workouts,weight,records")).toEqual(["workouts", "records"]);
    expect(parseYearStats(undefined)).toEqual([]);
    const all = "workouts,training_hours,volume_kg,records,week_streak,active_days,habit_checks,activities";
    expect(parseYearStats(all)).toHaveLength(MAX_YEAR_STATS);
  });

  it("Werte ohne Daten werden nicht angeboten", () => {
    const v = toYearValues([
      { metric: "workouts", value: "12", label: null },
      { metric: "records", value: 0, label: null },
      { metric: "week_streak", value: 1, label: null },
      { metric: "top_exercise", value: 5, label: null },
      { metric: "unknown", value: 3, label: null },
      { metric: "volume_kg", value: 12345, label: null },
    ]);
    expect(v.workouts).toEqual({ value: 12, label: null });
    expect(v.records).toBeNull();
    expect(v.week_streak).toBeNull();
    expect(v.top_exercise).toBeNull();
    expect(v.volume_kg?.value).toBe(12345);
  });

  it("Einheiten für Gewicht und Strecke", () => {
    expect(volumeParts(12345, "metric")).toEqual({ value: 12.3, unit: "t" });
    expect(volumeParts(800, "metric")).toEqual({ value: 800, unit: "kg" });
    expect(volumeParts(1000, "imperial")).toEqual({ value: 2205, unit: "lb" });
    expect(distanceParts(42.2, "metric")).toEqual({ value: 42, unit: "km" });
    expect(distanceParts(100, "imperial")).toEqual({ value: 62, unit: "mi" });
  });
});
