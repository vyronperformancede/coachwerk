import { describe, expect, it } from "vitest";
import { averages, lastDays, lowStreak } from "./daily-check";

describe("Tägliche Ein-Tipp-Abfrage", () => {
  it("letzte Tage über Monatsgrenzen", () => {
    expect(lastDays("2026-03-02", 3)).toEqual(["2026-02-28", "2026-03-01", "2026-03-02"]);
  });
  it("Durchschnitt ignoriert leere Werte", () => {
    expect(averages([
      { log_date: "2026-12-01", mood: 4, energy: null, sleep: 2 },
      { log_date: "2026-12-02", mood: 5, energy: null, sleep: 3 },
    ])).toEqual({ mood: 4.5, energy: null, sleep: 2.5 });
  });
  it("Hinweis bei mehreren schlechten Tagen in Folge", () => {
    const rows = [1, 2, 2, 5].map((v, i) => ({ log_date: `2026-12-1${i}`, mood: v, energy: null, sleep: null }));
    expect(lowStreak(rows, "mood")).toBe(true);
    expect(lowStreak(rows.slice(0, 2), "mood")).toBe(false);
    expect(lowStreak(rows, "energy")).toBe(false);
  });
});
