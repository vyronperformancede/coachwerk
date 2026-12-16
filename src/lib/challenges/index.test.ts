import { describe, expect, it } from "vitest";
import { addDaysIso, balanceTeams, CHALLENGE_PRESETS, presetById, progressPct, riskyTerms } from ".";

describe("challenges", () => {
  it("blocks risky topics", () => {
    expect(riskyTerms("5 kg abnehmen in 30 Tagen")).toContain("abnehm");
    expect(riskyTerms("Kalorien-Defizit Challenge")).not.toEqual([]);
    expect(riskyTerms("Intervallfasten Woche")).toContain("fasten");
    expect(riskyTerms("Weight loss sprint")).toContain("weight loss");
    expect(riskyTerms("Diät-Challenge")).not.toEqual([]);
    expect(riskyTerms("Ozempic Gruppe")).not.toEqual([]);
  });
  it("allows activity topics", () => {
    expect(riskyTerms("10.000 Schritte am Tag", "Jeden Tag bewegen")).toEqual([]);
    expect(riskyTerms("12 Trainingseinheiten im März")).toEqual([]);
    expect(riskyTerms("Wasser trinken", "Gläser")).toEqual([]);
  });
  it("progress", () => {
    expect(progressPct(5, 10)).toBe(50);
    expect(progressPct(15, 10)).toBe(100);
    expect(progressPct(5, null)).toBeNull();
  });
  it("balances teams into the smallest team", () => {
    const m = balanceTeams(["a", "b"], [
      { clientId: "1", teamId: "a" }, { clientId: "2", teamId: "a" }, { clientId: "3", teamId: null }, { clientId: "4", teamId: null }, { clientId: "5", teamId: null },
    ]);
    expect([...m.entries()]).toEqual([["3", "b"], ["4", "b"], ["5", "a"]]);
    expect(balanceTeams([], [{ clientId: "1", teamId: null }]).size).toBe(0);
    // unbekanntes Team gilt als ohne Team
    expect(balanceTeams(["a"], [{ clientId: "1", teamId: "x" }]).get("1")).toBe("a");
  });
  it("presets are safe and dated", () => {
    expect(presetById("steps100k")?.metric).toBe("steps");
    expect(presetById("nope")).toBeNull();
    expect(addDaysIso("2026-12-30", 3)).toBe("2027-01-02");
    for (const p of CHALLENGE_PRESETS) expect(p.days).toBeLessThanOrEqual(366);
  });
});
