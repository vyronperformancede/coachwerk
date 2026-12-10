import { describe, expect, it } from "vitest";
import { aggregate, bucketStart, fromDisplay, goalLine, goalProgress, movingAverage, rangeStart, toDisplay } from "./series";

describe("Fortschritts-Zeitreihen", () => {
  it("bildet Zeiträume (Woche beginnt Montag)", () => {
    expect(bucketStart("2026-03-04", "week")).toBe("2026-03-02");
    expect(bucketStart("2026-03-01", "week")).toBe("2026-02-23");
    expect(bucketStart("2026-03-04", "month")).toBe("2026-03-01");
    expect(bucketStart("2026-03-04", "year")).toBe("2026-01-01");
  });
  it("aggregiert Mittelwert, Summe und letzten Wert", () => {
    const pts = [{ date: "2026-03-02", value: 80 }, { date: "2026-03-04", value: 82 }, { date: "2026-03-10", value: 79 }];
    expect(aggregate(pts, "week", "avg")).toEqual([{ date: "2026-03-02", value: 81 }, { date: "2026-03-09", value: 79 }]);
    expect(aggregate(pts, "month", "sum")).toEqual([{ date: "2026-03-01", value: 241 }]);
    expect(aggregate(pts, "month", "last")).toEqual([{ date: "2026-03-01", value: 79 }]);
  });
  it("berechnet gleitenden Durchschnitt über Kalendertage", () => {
    const pts = [{ date: "2026-03-01", value: 80 }, { date: "2026-03-03", value: 82 }, { date: "2026-03-10", value: 78 }];
    const ma = movingAverage(pts, 7);
    expect(ma.map((p) => p.value)).toEqual([80, 81, 78]);
  });
  it("Zeitraumbeginn", () => {
    expect(rangeStart("2026-03-30", "30")).toBe("2026-03-01");
    expect(rangeStart("2026-03-30", "all")).toBeNull();
  });
  it("Zielverlauf und Zielfortschritt", () => {
    const goal = { start_value: 82, target_value: 78, start_date: "2026-03-01", target_date: "2026-05-01" };
    expect(goalLine(goal, [])).toEqual([{ date: "2026-03-01", value: 82 }, { date: "2026-05-01", value: 78 }]);
    expect(goalProgress(goal, 80)).toBe(50);
    expect(goalProgress(goal, 85)).toBe(0);
    expect(goalProgress({ ...goal, start_value: null }, 80)).toBeNull();
    expect(goalLine({ ...goal, start_value: null }, [{ date: "2026-03-02", value: 81 }])[0].value).toBe(81);
  });
  it("rechnet Einheiten um", () => {
    expect(toDisplay(100, "mass", "imperial")).toBeCloseTo(220.462, 2);
    expect(fromDisplay(10, "length", "imperial")).toBeCloseTo(25.4, 5);
    expect(toDisplay(80, "mass", "metric")).toBe(80);
  });
});
