import { describe, expect, it } from "vitest";
import { dayTypeFor, fastingProgress, fastingStreak, formatDuration, goalsForDay, hasRestGoals, kcalFromMacros, supplementAdherence, supplementDue, type GoalSettings } from "./day-goals";

const base: GoalSettings = {
  kcal_goal: 2600, protein_goal_g: 180, carbs_goal_g: 300, fat_goal_g: 75,
  rest_kcal_goal: null, rest_protein_goal_g: null, rest_carbs_goal_g: null, rest_fat_goal_g: null, training_weekdays: [0, 2, 4],
};

describe("goalsForDay", () => {
  it("ohne Ruhetag-Ziele gibt es keine Unterscheidung", () => {
    expect(hasRestGoals(base)).toBe(false);
    expect(goalsForDay(base, 1, false)).toEqual({ kcal: 2600, protein_g: 180, carbs_g: 300, fat_g: 75, dayType: null });
  });
  it("Ruhetag nutzt eigene Werte, leere Felder übernehmen den Trainingstag", () => {
    const s = { ...base, rest_kcal_goal: 2200, rest_carbs_goal_g: 200 };
    expect(goalsForDay(s, 1, false)).toEqual({ kcal: 2200, protein_g: 180, carbs_g: 200, fat_g: 75, dayType: "rest" });
    expect(goalsForDay(s, 0, false).dayType).toBe("training");
  });
  it("ein protokolliertes Training macht jeden Tag zum Trainingstag", () => {
    expect(dayTypeFor(6, [0, 2], true)).toBe("training");
    expect(dayTypeFor(6, [0, 2], false)).toBe("rest");
  });
  it("ohne Einstellungen keine Ziele", () => {
    expect(goalsForDay(null, 0, false).kcal).toBeNull();
  });
  it("kcal aus Makros", () => {
    expect(kcalFromMacros(180, 300, 75)).toBe(2595);
    expect(kcalFromMacros(null, null, null)).toBeNull();
  });
});

describe("Fasten", () => {
  const start = "2026-12-13T08:00:00Z";
  it("Fortschritt und Restzeit", () => {
    const p = fastingProgress(start, 16, Date.parse("2026-12-13T16:00:00Z"));
    expect(p.pct).toBe(0.5);
    expect(p.reached).toBe(false);
    expect(formatDuration(p.remainingMs)).toBe("08:00:00");
  });
  it("Ziel erreicht, Dauer über 24 h", () => {
    const p = fastingProgress(start, 16, Date.parse("2026-12-14T10:30:05Z"));
    expect(p.reached).toBe(true);
    expect(p.remainingMs).toBe(0);
    expect(formatDuration(p.elapsedMs)).toBe("26:30:05");
    expect(formatDuration(p.elapsedMs, false)).toBe("26:30");
  });
  it("Serie zählt erreichte Fasten bis zum ersten abgebrochenen", () => {
    const s = (h: number, target: number) => ({ started_at: start, ended_at: new Date(Date.parse(start) + h * 3_600_000).toISOString(), target_hours: target });
    expect(fastingStreak([{ started_at: start, ended_at: null, target_hours: 16 }, s(16.5, 16), s(17, 16), s(10, 16), s(20, 16)])).toBe(2);
  });
});

describe("Supplements", () => {
  it("fällig nach Wochentagen", () => {
    expect(supplementDue([], 3)).toBe(true);
    expect(supplementDue([0, 2], 3)).toBe(false);
  });
  it("Einnahmetreue berücksichtigt Anlagedatum und Wochentage", () => {
    const items = [
      { id: "a", weekdays: [], created_at: "2026-12-01T10:00:00Z" },
      { id: "b", weekdays: [0], created_at: "2026-12-08T10:00:00Z" },
    ];
    const days = [{ date: "2026-12-07", weekday: 0 }, { date: "2026-12-08", weekday: 1 }];
    const r = supplementAdherence(items, [{ item_id: "a", intake_date: "2026-12-07" }], days);
    expect(r).toEqual({ due: 2, taken: 1, pct: 50 });
  });
});
