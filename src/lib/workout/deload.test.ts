import { describe, expect, it } from "vitest";
import { deloadAdvice, mondayOf, type DeloadWeek } from "./deload";

const w = (sessions: number, volume: number, rpe: number | null): DeloadWeek => ({ week: "2026-01-05", sessions, volume, rpe });

describe("deloadAdvice", () => {
  it("schlägt nach vielen harten Wochen eine Entlastung vor", () => {
    const weeks = [w(3, 10000, 7.5), w(3, 10500, 7.5), w(3, 11000, 8), w(3, 11000, 8), w(4, 12000, 8.6), w(4, 14500, 9)];
    const r = deloadAdvice({ weeks, redDays: 0, weeksSinceDeload: null });
    expect(r.suggest).toBe(true);
    expect(r.reasons).toEqual(expect.arrayContaining(["streak", "rpe", "rpeRise", "volumeJump"]));
  });
  it("bleibt bei lockeren Wochen still", () => {
    const weeks = [w(3, 10000, 7), w(3, 10000, 7), w(3, 10000, 7), w(3, 10000, 7), w(3, 10000, 7)];
    expect(deloadAdvice({ weeks, redDays: 0, weeksSinceDeload: 2 }).suggest).toBe(false);
  });
  it("braucht mindestens 4 Trainingswochen am Stück", () => {
    const weeks = [w(3, 10000, 9), w(1, 2000, 9), w(3, 10000, 9), w(3, 15000, 9.5)];
    expect(deloadAdvice({ weeks, redDays: 3, weeksSinceDeload: null }).suggest).toBe(false);
  });
  it("rote Erholungstage zählen mit", () => {
    const weeks = [w(3, 10000, 8), w(3, 10000, 8), w(3, 10000, 8), w(3, 10000, 8.6), w(3, 10000, 8.6)];
    expect(deloadAdvice({ weeks, redDays: 3, weeksSinceDeload: 3 }).suggest).toBe(true);
  });
});

describe("mondayOf", () => {
  it("liefert den Montag", () => {
    expect(mondayOf("2026-12-18")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
  });
});
