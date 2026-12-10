import { describe, expect, it } from "vitest";
import { programWeekFor, weekdayIndex } from "./training-schedule";

describe("Trainingsplan-Kalender", () => {
  it("Wochentag mit Montag = 0", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0); // Montag
    expect(weekdayIndex("2026-12-13")).toBe(6); // Sonntag
  });
  it("Programmwoche ab Kalenderwoche des Starts", () => {
    expect(programWeekFor("2026-12-09", "2026-12-09", 4, false)).toBe(0);
    expect(programWeekFor("2026-12-09", "2026-12-14", 4, false)).toBe(1);
    expect(programWeekFor("2026-12-09", "2026-12-08", 4, false)).toBeNull();
    expect(programWeekFor("2026-12-09", "2027-01-05", 4, false)).toBeNull();
    expect(programWeekFor("2026-12-09", "2027-01-05", 4, true)).toBe(0);
  });
});
