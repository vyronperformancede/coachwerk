import { describe, expect, it } from "vitest";
import { dueForAutoSync, parsePrefs, stepsFromAggregated, weightFromSamples, workoutLabel, workoutsFromHealth, AUTO_INTERVAL_MS } from "./health-sync";

describe("health-sync", () => {
  it("liest Einstellungen robust", () => {
    expect(parsePrefs(null).linked).toBe(false);
    expect(parsePrefs("kaputt").steps).toBe(true);
    expect(parsePrefs(JSON.stringify({ steps: false, linked: true, last: 5 }))).toMatchObject({ steps: false, weight: true, linked: true, last: 5 });
  });

  it("gleicht automatisch höchstens alle 3 Stunden ab", () => {
    const p = { ...parsePrefs(null), linked: true, last: 1000 };
    expect(dueForAutoSync(p, 1000 + AUTO_INTERVAL_MS - 1)).toBe(false);
    expect(dueForAutoSync(p, 1000 + AUTO_INTERVAL_MS)).toBe(true);
    expect(dueForAutoSync({ ...p, linked: false }, 1e15)).toBe(false);
  });

  it("summiert Schritte je Tag und lässt leere Tage weg", () => {
    const r = stepsFromAggregated([
      { startDate: "2026-12-17T10:00:00", values: { sum: 8123.4 } },
      { startDate: "2026-12-18T10:00:00", value: 0 },
      { startDate: "2026-12-19T10:00:00", value: 300_000 },
    ]);
    expect(r).toEqual([{ metric: "steps", day: "2026-12-17", value: 8123 }]);
  });

  it("nimmt je Tag den letzten Gewichtswert", () => {
    const r = weightFromSamples([
      { startDate: "2026-12-18T07:00:00", value: 81.234, unit: "kilogram" },
      { startDate: "2026-12-18T21:00:00", value: 82, unit: "kilogram" },
      { startDate: "2026-12-17T07:00:00", value: 80500, unit: "gram" },
      { startDate: "2026-12-16T07:00:00", value: 5, unit: "kilogram" },
    ]);
    expect(r).toEqual(expect.arrayContaining([{ metric: "weight", day: "2026-12-18", value: 82 }, { metric: "weight", day: "2026-12-17", value: 80.5 }]));
    expect(r).toHaveLength(2);
  });

  it("ordnet Workouts den Aktivitätstypen zu", () => {
    const r = workoutsFromHealth([
      { workoutType: "running", duration: 1800, totalDistance: 5012, startDate: "2026-12-18T07:00:00", platformId: "A" },
      { workoutType: "traditionalStrengthTraining", duration: 3600, startDate: "2026-12-18T18:00:00", platformId: "B" },
      { workoutType: "yoga", duration: 600, startDate: "2026-12-18T18:00:00" },
    ]);
    expect(r).toEqual([
      { id: "A", type: "running", day: "2026-12-18", minutes: 30, km: 5.01 },
      { id: "B", type: "other", label: "Traditional Strength Training", day: "2026-12-18", minutes: 60 },
    ]);
    expect(workoutLabel("highIntensityIntervalTraining")).toBe("High Intensity Interval Training");
  });
});
