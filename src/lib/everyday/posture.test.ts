import { describe, expect, it } from "vitest";
import { levelOf, measurePose, summarizePosture, postureFixes } from "./posture";
import type { Landmark } from "@/lib/formcheck/pose";

function pose(points: Record<number, [number, number]>): Landmark[] {
  return Array.from({ length: 33 }, (_, i) => ({ x: points[i]?.[0] ?? 0.5, y: points[i]?.[1] ?? 0.5, visibility: points[i] ? 0.99 : 0.1 }));
}

describe("Haltungs-Check", () => {
  it("misst Schulterschiefstand vorne", () => {
    const p = pose({ 0: [0.5, 0.2], 11: [0.6, 0.32], 12: [0.4, 0.3], 23: [0.57, 0.6], 24: [0.43, 0.6] });
    const m = measurePose(p, "front", 1)!;
    expect(m.shoulderTilt!).toBeGreaterThan(5); // linke Schulter tiefer
    expect(Math.abs(m.hipTilt!)).toBeLessThan(0.1);
    expect(Math.abs(m.headShift!)).toBeLessThan(1);
  });
  it("erkennt Kopf vor der Schulter seitlich", () => {
    // Blick nach rechts: Nase rechts vom Ohr
    const p = pose({ 0: [0.62, 0.2], 7: [0.58, 0.21], 11: [0.5, 0.3], 23: [0.5, 0.6] });
    const m = measurePose(p, "side", 1)!;
    expect(m.headForward!).toBeCloseTo(26.7, 0);
    expect(Math.abs(m.shoulderForward!)).toBeLessThan(0.1);
  });
  it("gibt null ohne sichtbare Punkte", () => {
    expect(measurePose(pose({}), "front", 1)).toBeNull();
  });
  it("fasst per Median zusammen und vergibt Punkte", () => {
    const s = Array.from({ length: 9 }, (_, i) => ({ shoulderTilt: i === 0 ? 30 : 1, hipTilt: 0.5, headShift: 2 }));
    const r = summarizePosture(s, "front")!;
    expect(r.metrics.shoulderTilt).toBe(1);
    expect(r.score).toBe(100);
    expect(postureFixes(r)).toEqual([]);
    const bad = summarizePosture(Array.from({ length: 6 }, () => ({ headForward: 25, shoulderForward: 4 })), "side")!;
    expect(bad.levels.headForward).toBe("strong");
    expect(bad.score).toBe(74);
    expect(postureFixes(bad)).toEqual(["headForward"]);
  });
  it("braucht mindestens 5 Bilder", () => {
    expect(summarizePosture([{ shoulderTilt: 1 }], "front")).toBeNull();
    expect(levelOf("hipTilt", -3)).toBe("mild");
  });
});
