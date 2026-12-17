import { describe, expect, it } from "vitest";
import { addDays, daysToReach, forecastGoal, isAggressiveWeightRate, isForecastMetric, linearFit, projection, sliderRange } from "./forecast";
import type { Point } from "./series";

const today = "2027-01-31";
/** n Messungen alle `every` Tage rückwärts ab heute, Tempo `perWeek` */
function series(start: number, perWeek: number, n = 8, every = 4, endOffset = 0): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const back = (n - 1 - i) * every + endOffset;
    return { date: addDays(today, -back), value: start + (perWeek / 7) * ((n - 1 - i) * -every) };
  });
}

describe("linearFit", () => {
  it("findet Steigung und Achsenabschnitt", () => {
    const pts = [{ date: "2027-01-01", value: 80 }, { date: "2027-01-08", value: 79.3 }, { date: "2027-01-15", value: 78.6 }];
    const { slope, intercept } = linearFit(pts, "2027-01-15");
    expect(slope * 7).toBeCloseTo(-0.7, 6);
    expect(intercept).toBeCloseTo(78.6, 6);
  });
});

describe("daysToReach / projection", () => {
  it("rechnet Tage bei passendem Tempo", () => {
    expect(daysToReach(80, 75, -0.5)).toBe(70);
    expect(daysToReach(80, 75, 0.5)).toBeNull();
    expect(daysToReach(80, 80, 0)).toBe(0);
  });
  it("kappt die Linie bei zwei Jahren", () => {
    const p = projection(80, 70, -0.05, today);
    expect(p[1].date).toBe(addDays(today, 730));
    expect(p[1].value).toBeGreaterThan(70);
  });
});

describe("forecastGoal", () => {
  const goal = { start_value: 84, target_value: 75, start_date: "2026-11-01", target_date: null };

  it("prognostiziert das Datum beim aktuellen Tempo", () => {
    const f = forecastGoal(goal, series(80, -0.5), today);
    expect(f.status).toBe("projected");
    expect(f.direction).toBe(-1);
    expect(f.current).toBeCloseTo(80, 5);
    expect(f.ratePerWeek).toBeCloseTo(-0.5, 5);
    expect(f.eta).toBe(addDays(today, 70));
  });

  it("vergleicht mit dem Zieldatum", () => {
    const pts = series(80, -0.5);
    expect(forecastGoal({ ...goal, target_date: addDays(today, 70) }, pts, today).status).toBe("onTrack");
    expect(forecastGoal({ ...goal, target_date: addDays(today, 120) }, pts, today).status).toBe("ahead");
    const behind = forecastGoal({ ...goal, target_date: addDays(today, 35) }, pts, today);
    expect(behind.status).toBe("behind");
    expect(behind.requiredPerWeek).toBeCloseTo(-1, 5);
  });

  it("erkennt die falsche Richtung und Stillstand", () => {
    expect(forecastGoal(goal, series(80, 0.4), today).status).toBe("wrongDirection");
    expect(forecastGoal(goal, series(80, 0.01), today).status).toBe("flat");
    expect(forecastGoal(goal, series(80, 0), today).status).toBe("flat");
  });

  it("meldet erreichte Ziele und Aufbauziele", () => {
    expect(forecastGoal(goal, series(74.8, -0.3), today).status).toBe("reached");
    const gain = forecastGoal({ start_value: 60, target_value: 65, start_date: "2026-11-01", target_date: null }, series(62, 0.25), today);
    expect(gain.direction).toBe(1);
    expect(gain.status).toBe("projected");
    expect(gain.eta).toBe(addDays(today, 84));
  });

  it("braucht genug und aktuelle Messwerte", () => {
    expect(forecastGoal(goal, series(80, -0.5, 3), today).status).toBe("notEnoughData");
    expect(forecastGoal(goal, series(80, -0.5, 8, 1), today).status).toBe("notEnoughData"); // nur 7 Tage Spanne
    expect(forecastGoal(goal, series(80, -0.5, 8, 4, 30), today).status).toBe("notEnoughData"); // veraltet
    expect(forecastGoal(goal, [], today).status).toBe("notEnoughData");
  });

  it("nimmt bei langer Pause ein längeres Fenster", () => {
    const pts = series(80, -0.5, 5, 9);
    expect(forecastGoal(goal, pts, today).status).toBe("projected");
  });

  it("setzt mehr als zwei Jahre auf tooFar", () => {
    expect(forecastGoal(goal, series(80, -0.04), today).status).toBe("tooFar");
  });

  it("ohne Startwert zählt die Richtung ab dem ersten Messwert", () => {
    const f = forecastGoal({ ...goal, start_value: null }, series(80, -0.5), today);
    expect(f.direction).toBe(-1);
  });
});

describe("sliderRange", () => {
  it("startet beim aktuellen Tempo und deckt das nötige Tempo ab", () => {
    const r = sliderRange({ current: 80, target: 75, ratePerWeek: -0.5, requiredPerWeek: -1 }, 1);
    expect(r.initial).toBeCloseTo(0.5, 5);
    expect(r.max).toBeGreaterThanOrEqual(1.5);
    expect(r.min).toBe(r.step);
  });
  it("nimmt bei falscher Richtung das nötige Tempo", () => {
    const r = sliderRange({ current: 80, target: 75, ratePerWeek: 0.3, requiredPerWeek: -0.6 }, 1);
    expect(r.initial).toBeCloseTo(0.6, 1);
  });
});

describe("Hilfen", () => {
  it("kennt prognosefähige Kennzahlen", () => {
    expect(isForecastMetric("weight")).toBe(true);
    expect(isForecastMetric("c_bench")).toBe(true);
    expect(isForecastMetric("steps")).toBe(false);
  });
  it("markiert sehr hohes Abnehmtempo", () => {
    expect(isAggressiveWeightRate("weight", 80, -0.9)).toBe(true);
    expect(isAggressiveWeightRate("weight", 80, -0.5)).toBe(false);
    expect(isAggressiveWeightRate("waist", 80, -2)).toBe(false);
  });
});
