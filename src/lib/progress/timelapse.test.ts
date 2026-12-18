import { describe, expect, it } from "vitest";
import { frameAt, timelapseSeconds } from "./timelapse";

describe("Zeitraffer", () => {
  it("zeigt Bilder nacheinander mit Überblendung", () => {
    expect(frameAt(0, 3, 1)).toEqual({ i: 0, next: 1, mix: 0 });
    const f = frameAt(0.9, 3, 1);
    expect(f.i).toBe(0);
    expect(f.mix).toBeGreaterThan(0.5);
    expect(frameAt(1.2, 3, 1).i).toBe(1);
    expect(frameAt(9, 3, 1)).toEqual({ i: 2, next: 2, mix: 0 });
  });
  it("rechnet die Dauer", () => {
    expect(timelapseSeconds(4, 1)).toBe(5);
    expect(timelapseSeconds(4, 0.6)).toBeCloseTo(3);
  });
});
