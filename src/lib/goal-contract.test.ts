import { describe, expect, it } from "vitest";
import { contractProgress, milestoneState } from "./goal-contract";

describe("Zielvertrag-Meilensteine", () => {
  const m = { label: "Erste 3 kg", metric_key: "weight" as const, start: 82, target: 79, due: "2027-01-31" };
  it("Fortschritt und Abhaken bei Abnahme", () => {
    expect(milestoneState(m, 80.5, "2027-01-10")).toMatchObject({ pct: 50, reached: false, overdue: false });
    expect(milestoneState(m, 78.9, "2027-01-10")).toMatchObject({ pct: 100, reached: true });
  });
  it("Zunahme (z. B. Oberarm) und überfällig", () => {
    const arm = { label: "Arm", metric_key: "arm" as const, start: 32, target: 34, due: "2027-01-01" };
    expect(milestoneState(arm, 33, "2027-02-01")).toMatchObject({ pct: 50, reached: false, overdue: true });
    expect(milestoneState(arm, null, "2026-12-01")).toMatchObject({ pct: 0, reached: false, overdue: false });
  });
  it("zählt erreichte Meilensteine", () => {
    expect(contractProgress([milestoneState(m, 78, "2027-01-01"), milestoneState(m, 81, "2027-01-01")])).toEqual({ reached: 1, total: 2 });
  });
});
