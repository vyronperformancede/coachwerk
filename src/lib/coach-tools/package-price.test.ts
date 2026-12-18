import { describe, expect, it } from "vitest";
import { packagePrice, realMinutesPerClient } from "./package-price";

describe("Paketpreis-Rechner", () => {
  it("rechnet Preis aus Wunsch-Einkommen, Kapazität und Kosten", () => {
    const r = packagePrice({ targetIncome: 3000, hoursPerWeek: 20, minutesPerClient: 60, fixedCosts: 200, reservePct: 30, feePct: 3 });
    expect(r.capacity).toBe(20);
    expect(r.plannedClients).toBe(16);
    // (3000/0.7 + 200) / 0.97 = 4624 -> / 16 = 289 -> 289 (auf …9 gerundet: 290-1)
    expect(r.revenueNeeded).toBe(4624);
    expect(r.monthlyPrice).toBe(289);
    expect(r.packages.map((p) => p.monthly)).toEqual([289, 274, 264]);
    expect(r.packages[2].total).toBe(264 * 6);
  });
  it("bleibt bei Randwerten stabil", () => {
    const r = packagePrice({ targetIncome: 0, hoursPerWeek: 0, minutesPerClient: 0, fixedCosts: 0, reservePct: 0, feePct: 0 });
    expect(r.capacity).toBe(0);
    expect(r.plannedClients).toBe(1);
    expect(r.monthlyPrice).toBe(0);
  });
  it("schätzt echte Zeit pro Kunde", () => {
    expect(realMinutesPerClient({ messages: 120, checkinReviews: 20, planVersions: 4, appointmentMinutes: 120, clients: 10 })).toBe(Math.round((180 + 120 + 100 + 120) / 10 / (30 / 7)));
    expect(realMinutesPerClient({ messages: 2, checkinReviews: 0, planVersions: 0, appointmentMinutes: 0, clients: 3 })).toBeNull();
    expect(realMinutesPerClient({ messages: 100, checkinReviews: 0, planVersions: 0, appointmentMinutes: 0, clients: 0 })).toBeNull();
  });
});
