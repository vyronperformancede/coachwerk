import { describe, expect, it } from "vitest";
import { maintenancePlan } from "./maintenance";

describe("Erhaltungsplan", () => {
  it("nach Abnehmen etwas mehr Kalorien, Korridor und Training", () => {
    const r = maintenancePlan({ weightFirst: 84, weightLast: 78, avgKcal: 1900, perWeek: 3.4, avgProteinG: 140 });
    expect(r.change).toBe(-6);
    expect(r.kcal).toBe(2050);
    expect(r.proteinG).toBe(125);
    expect(r.sessions).toBe(3);
    expect(r.corridor).toEqual({ from: 76.5, to: 79.5 });
  });
  it("ohne Ernährungsdaten aus dem Gewicht, ohne alles minimal", () => {
    expect(maintenancePlan({ weightFirst: null, weightLast: 70, avgKcal: null, perWeek: 1, avgProteinG: null })).toMatchObject({ kcal: 2150, sessions: 2, change: null });
    expect(maintenancePlan({ weightFirst: null, weightLast: null, avgKcal: null, perWeek: 0, avgProteinG: null })).toEqual({ change: null, kcal: null, proteinG: null, sessions: 2, corridor: null });
  });
});
