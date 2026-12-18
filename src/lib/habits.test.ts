import { describe, expect, it } from "vitest";
import { avgSpeedKmh, completionRate, isDueOn, jokerCandidate, streak, weekProgress, type HabitDef } from "./habits";

const daily = (o: Partial<HabitDef> = {}): HabitDef => ({ kind: "check", target_value: null, frequency: "daily", weekdays: [], times_per_week: null, start_date: "2026-03-01", end_date: null, ...o });
const logs = (...dates: string[]) => new Map(dates.map((d) => [d, 1]));

describe("Gewohnheiten", () => {
  it("Fälligkeit nach Wochentagen und Zeitraum", () => {
    const h = daily({ weekdays: [0, 2, 4] }); // Mo, Mi, Fr
    expect(isDueOn(h, "2026-03-02")).toBe(true); // Montag
    expect(isDueOn(h, "2026-03-03")).toBe(false);
    expect(isDueOn(h, "2026-02-27")).toBe(false); // vor Start
    expect(isDueOn(daily({ end_date: "2026-03-05" }), "2026-03-06")).toBe(false);
  });
  it("Wochenfortschritt täglich und wöchentlich", () => {
    expect(weekProgress(daily({ weekdays: [0, 2, 4] }), logs("2026-03-02", "2026-03-04"), "2026-03-05")).toMatchObject({ done: 2, target: 3 });
    const weekly = daily({ frequency: "weekly", times_per_week: 3 });
    expect(weekProgress(weekly, logs("2026-03-03"), "2026-03-08")).toMatchObject({ done: 1, target: 3 });
  });
  it("Zielwert bei Zählgewohnheiten", () => {
    const h = daily({ kind: "count", target_value: 8000 });
    const m = new Map([["2026-03-02", 9000], ["2026-03-03", 5000]]);
    expect(weekProgress(h, m, "2026-03-02").done).toBe(1);
  });
  it("Serie: offener heutiger Tag unterbricht nicht, verpasster Tag schon", () => {
    const h = daily();
    expect(streak(h, logs("2026-03-03", "2026-03-04"), "2026-03-05")).toBe(2);
    expect(streak(h, logs("2026-03-03", "2026-03-04", "2026-03-05"), "2026-03-05")).toBe(3);
    expect(streak(h, logs("2026-03-02", "2026-03-04"), "2026-03-05")).toBe(1);
    // Nicht vorgesehene Tage werden übersprungen
    expect(streak(daily({ weekdays: [0, 2] }), logs("2026-03-02", "2026-03-04"), "2026-03-05")).toBe(2);
  });
  it("Serien-Joker überbrückt einen verpassten Tag", () => {
    const h = daily();
    const l = logs("2026-03-02", "2026-03-04");
    expect(jokerCandidate(h, l, "2026-03-05", new Set())).toBe("2026-03-03");
    expect(streak(h, l, "2026-03-05", new Set(["2026-03-03"]))).toBe(3);
    expect(jokerCandidate(h, l, "2026-03-05", new Set(["2026-03-03"]))).toBeNull(); // 01.03. liegt außerhalb von 3 Tagen
    expect(jokerCandidate(daily({ frequency: "weekly", times_per_week: 1 }), l, "2026-03-05", new Set())).toBeNull();
  });
  it("Erfüllungsquote", () => {
    expect(completionRate(daily(), logs("2026-03-02", "2026-03-03"), "2026-03-02", "2026-03-05")).toBe(50);
    expect(completionRate(daily({ weekdays: [6] }), new Map(), "2026-03-02", "2026-03-05")).toBeNull();
  });
  it("Geschwindigkeit nur aus erfassten Werten", () => {
    expect(avgSpeedKmh(10, 50)).toBe(12);
    expect(avgSpeedKmh(null, 50)).toBeNull();
  });
});
