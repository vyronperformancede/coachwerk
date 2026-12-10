import { describe, expect, it } from "vitest";
import { angleDeg, formatTime, simplify, visibleAt } from ".";

describe("video helpers", () => {
  it("angle respects aspect ratio", () => {
    expect(angleDeg([0, 0.5], [0.5, 0.5], [0.5, 0], 1)).toBe(90);
    expect(angleDeg([0, 0], [0.5, 0.5], [1, 0], 1)).toBe(90);
    // 16:9 – gleiche normierte Diagonale ergibt keinen rechten Winkel mehr
    expect(angleDeg([0, 0], [0.5, 0.5], [1, 0], 16 / 9)).toBeGreaterThan(90);
    expect(angleDeg([0.5, 0.5], [0.5, 0.5], [1, 0])).toBe(0);
  });
  it("visibility window", () => {
    expect(visibleAt({ t_start: 1, t_end: null, kind: "line" }, 2.5)).toBe(true);
    expect(visibleAt({ t_start: 1, t_end: null, kind: "line" }, 3.5)).toBe(false);
    expect(visibleAt({ t_start: 1, t_end: 5, kind: "angle" }, 4.9)).toBe(true);
    expect(visibleAt({ t_start: 1, t_end: null, kind: "comment" }, 1)).toBe(false);
  });
  it("formats and simplifies", () => {
    expect(formatTime(75.5)).toBe("1:15.50");
    const pts = Array.from({ length: 1000 }, (_, i) => [i / 1000, 0.5] as [number, number]);
    expect(simplify(pts).length).toBeLessThanOrEqual(200);
  });
});
