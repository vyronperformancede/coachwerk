import { describe, expect, it } from "vitest";
import { dueDateValid, pregnancyStatus } from "./pregnancy";

describe("Schwangerschafts-Modus", () => {
  it("rechnet Woche und Trimester aus dem Termin", () => {
    const s = pregnancyStatus("2027-06-01", "2026-12-18")!;
    // Beginn 2026-08-25, also 115 Tage = 16 + 3
    expect(s.weeks).toBe(16);
    expect(s.days).toBe(3);
    expect(s.trimester).toBe(2);
    expect(s.extraKcal).toBe(250);
    expect(s.avoidSupine).toBe(true);
    expect(s.daysToDue).toBe(165);
  });
  it("erstes und drittes Trimester", () => {
    expect(pregnancyStatus("2027-08-10", "2026-12-18")!.trimester).toBe(1);
    const late = pregnancyStatus("2027-01-20", "2026-12-18")!;
    expect(late.trimester).toBe(3);
    expect(late.extraKcal).toBe(500);
  });
  it("prüft den Termin", () => {
    expect(dueDateValid("2027-06-01", "2026-12-18")).toBe(true);
    expect(dueDateValid("2028-06-01", "2026-12-18")).toBe(false);
    expect(dueDateValid("2026-11-01", "2026-12-18")).toBe(false);
    expect(pregnancyStatus("2028-06-01", "2026-12-18")).toBeNull();
  });
});
