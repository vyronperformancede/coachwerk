import { describe, expect, it } from "vitest";
import { resolvePeriod } from "./index";

describe("Berichtszeiträume", () => {
  const today = "2026-03-15";
  it("Voreinstellungen", () => {
    expect(resolvePeriod("7", undefined, undefined, today)).toEqual({ preset: "7", from: "2026-03-09", to: today });
    expect(resolvePeriod("monat", undefined, undefined, today)).toMatchObject({ from: "2026-03-01", to: today });
    expect(resolvePeriod("vormonat", undefined, undefined, today)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolvePeriod("jahr", undefined, undefined, today)).toMatchObject({ from: "2026-01-01", to: today });
    expect(resolvePeriod("quatsch", undefined, undefined, today)).toMatchObject({ preset: "30", from: "2026-02-14" });
  });
  it("individuell mit Prüfung und Begrenzung", () => {
    expect(resolvePeriod("individuell", "2026-01-10", "2026-01-20", today)).toEqual({ preset: "individuell", from: "2026-01-10", to: "2026-01-20" });
    expect(resolvePeriod("individuell", "2026-01-20", "2026-01-10", today).preset).toBe("30");
    expect(resolvePeriod("individuell", "2026-02-30", "2026-03-01", today).preset).toBe("30");
    expect(resolvePeriod("individuell", "2026-03-01", "2026-12-31", today).to).toBe(today);
    expect(resolvePeriod("individuell", "2000-01-01", "2026-03-15", today, "30", 365).from).toBe("2025-03-15");
  });
});
