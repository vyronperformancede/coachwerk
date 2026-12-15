import { describe, expect, it } from "vitest";
import { calculatePlates, PLATE_SIZES } from "./plates";

describe("calculatePlates", () => {
  it("lädt 100 kg auf der 20-kg-Stange mit 25 + 15", () => {
    const r = calculatePlates(100, 20, PLATE_SIZES);
    expect(r.perSide).toEqual([25, 15]);
    expect(r.total).toBe(100);
    expect(r.exact).toBe(true);
  });
  it("findet exakte Kombination, wo gierige Auswahl scheitert", () => {
    // pro Seite 20 kg nur aus 15er und 10er Scheiben: 10 + 10
    const r = calculatePlates(60, 20, [15, 10]);
    expect(r.perSide).toEqual([10, 10]);
    expect(r.exact).toBe(true);
  });
  it("meldet nächstmögliches Gewicht, wenn es nicht genau geht", () => {
    const r = calculatePlates(61, 20, [25, 20, 15, 10, 5, 2.5]);
    expect(r.exact).toBe(false);
    expect(r.total).toBe(60);
    const coarse = calculatePlates(63, 20, [20, 10, 5]);
    expect(coarse.exact).toBe(false);
    expect(coarse.total).toBe(60);
  });
  it("berücksichtigt Verschlüsse und leichte Ziele", () => {
    expect(calculatePlates(25, 20, PLATE_SIZES, true)).toMatchObject({ perSide: [], total: 25, exact: true });
    expect(calculatePlates(15, 20, PLATE_SIZES).belowBar).toBe(true);
    expect(calculatePlates(20, 20, PLATE_SIZES)).toMatchObject({ perSide: [], exact: true, belowBar: false });
  });
  it("funktioniert ohne Stange (Beinpresse)", () => {
    expect(calculatePlates(90, 0, PLATE_SIZES).perSide).toEqual([25, 20]);
  });
});
