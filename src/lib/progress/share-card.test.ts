import { describe, expect, it } from "vitest";
import { displayUrl, formatSigned, parseShareQuery, periodStart, weekStreak, weightChange } from "./share-card";

describe("Fortschrittskarte", () => {
  it("übernimmt nur bekannte Kennzahlen, höchstens drei, nichts standardmäßig", () => {
    expect(parseShareQuery(new URLSearchParams("")).s).toEqual([]);
    const q = parseShareQuery(new URLSearchParams("s=weight,labs,workouts,weight,habits,activities&format=square&period=12&name=1"));
    expect(q.s).toEqual(["weight", "workouts", "habits"]);
    expect(q.format).toBe("square");
    expect(q.period).toBe("12");
    expect(q.name).toBe(true);
    expect(q.link).toBe(false);
    const bad = parseShareQuery(new URLSearchParams("format=x&period=3&name=yes"));
    expect([bad.format, bad.period, bad.name]).toEqual(["story", "8", false]);
  });

  it("Zeitraum umfasst genau N Wochen inklusive heute", () => {
    expect(periodStart("2026-03-28", "4")).toBe("2026-03-01");
  });

  it("Gewichtsveränderung ab dem Wert vor Zeitraumbeginn", () => {
    const pts = [{ date: "2026-01-20", value: 90 }, { date: "2026-02-10", value: 88.4 }, { date: "2026-03-20", value: 84.8 }];
    expect(weightChange(pts, "2026-02-01", "2026-03-28")).toBe(-5.2);
    // ohne Vorwert: erster Wert im Zeitraum
    expect(weightChange(pts.slice(1), "2026-02-01", "2026-03-28")).toBe(-3.6);
    // zu wenige Messungen oder alle vor dem Zeitraum
    expect(weightChange(pts.slice(2), "2026-02-01", "2026-03-28")).toBeNull();
    expect(weightChange(pts.slice(0, 1).concat({ date: "2026-01-25", value: 89 }), "2026-02-01", "2026-03-28")).toBeNull();
  });

  it("zählt Trainingswochen in Folge; laufende Woche ohne Training bricht nicht ab", () => {
    // Do 2026-03-26; Wochen ab 23.03., 16.03., 09.03.
    expect(weekStreak(["2026-03-24", "2026-03-17", "2026-03-11", "2026-02-20"], "2026-03-26")).toBe(3);
    expect(weekStreak(["2026-03-17", "2026-03-11"], "2026-03-26")).toBe(2);
    expect(weekStreak(["2026-03-10"], "2026-03-26")).toBe(0);
  });

  it("formatiert Veränderungen mit echtem Vorzeichen", () => {
    expect(formatSigned(-5.2, "kg", "de-DE")).toBe("−5,2 kg");
    expect(formatSigned(3, "lb", "en-US")).toBe("+3 lb");
    expect(displayUrl("https://coachwerk.vyronshop.de/e/ABC123/")).toBe("coachwerk.vyronshop.de/e/ABC123");
  });
});
