import { describe, expect, it } from "vitest";
import { niceTicks } from "./line-chart";

describe("niceTicks", () => {
  it("deckt den höchsten Wert ab, auch wenn er zwischen zwei Strichen liegt", () => {
    const t = niceTicks(90, 95.3);
    expect(t[0]).toBeLessThanOrEqual(90);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(95.3);
  });
  it("funktioniert bei gleichen Werten", () => {
    const t = niceTicks(70, 70);
    expect(t[0]).toBeLessThanOrEqual(70);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(70);
  });
});
