import { describe, expect, it } from "vitest";
import { progressPct, riskyTerms } from ".";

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
});
