import { describe, expect, it } from "vitest";
import { bestOf, compareRows, parseCompareIds, weightChange } from "./client-compare";

const base = { createdAt: "2026-10-01T10:00:00Z", coachingStart: null, workouts14: 4, nutrition14: 10, checkinsDue28: 4, checkinsMissed28: 1, mood7: 3.55, weights: [], riskScore: 10 };

describe("Kundenvergleich", () => {
  it("berechnet Kennzahlen", () => {
    const [r] = compareRows([{ ...base, id: "a", coachingStart: "2026-11-20", weights: [{ day: "2026-12-10", kg: 80 }, { day: "2026-11-20", kg: 82.4 }] }], "2026-12-18");
    expect(r.values).toEqual({ weeks: 4, workouts14: 4, nutrition14: 10, checkinRate: 75, mood7: 3.6, weight: -2.4, risk: 10 });
  });
  it("ohne fällige Check-ins und mit einer Messung bleibt es leer", () => {
    const [r] = compareRows([{ ...base, id: "a", checkinsDue28: 0, weights: [{ day: "2026-12-10", kg: 80 }] }], "2026-12-18");
    expect(r.values.checkinRate).toBeNull();
    expect(r.values.weight).toBeNull();
    expect(weightChange([])).toBeNull();
  });
  it("hebt den besten Wert hervor, beim Risiko den niedrigsten", () => {
    const rows = compareRows([{ ...base, id: "a" }, { ...base, id: "b", workouts14: 7, riskScore: 40 }, { ...base, id: "c", workouts14: 2, riskScore: 5 }], "2026-12-18");
    expect(bestOf(rows, "workouts14")).toBe("b");
    expect(bestOf(rows, "risk")).toBe("c");
    expect(bestOf(rows, "nutrition14")).toBeNull();
    expect(bestOf(rows, "weight")).toBeNull();
  });
  it("liest IDs aus der Adresse", () => {
    const id = "6f1c6a8e-2b9a-4c1e-9a55-0f2a3b4c5d6e";
    expect(parseCompareIds(`${id},x,${id}`)).toEqual([id]);
    expect(parseCompareIds(["a", id])).toEqual([id]);
    expect(parseCompareIds(undefined)).toEqual([]);
  });
});
