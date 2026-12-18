import { describe, expect, it } from "vitest";
import { abSummary, pickVariant } from "./ab-test";

describe("A/B summary", () => {
  it("collects until both variants have enough views", () => {
    expect(abSummary([{ variant: "a", views: 100, clicks: 10 }, { variant: "b", views: 300, clicks: 40 }]).verdict).toBe("collecting");
  });
  it("detects a clear winner", () => {
    const s = abSummary([{ variant: "a", views: 1000, clicks: 50 }, { variant: "b", views: 1000, clicks: 90 }]);
    expect(s.verdict).toBe("bWins");
    expect(s.uplift).toBeCloseTo(0.8, 5);
    expect(s.pValue!).toBeLessThan(0.01);
  });
  it("reports no difference for similar rates", () => {
    expect(abSummary([{ variant: "a", views: 500, clicks: 50 }, { variant: "b", views: 500, clicks: 52 }]).verdict).toBe("noDiff");
  });
  it("sums days and picks variants evenly", () => {
    const s = abSummary([{ variant: "a", views: 100, clicks: 5 }, { variant: "a", views: 150, clicks: 5 }, { variant: "b", views: 250, clicks: 30 }]);
    expect(s.a.views).toBe(250);
    expect(pickVariant(0.1)).toBe("a");
    expect(pickVariant(0.9)).toBe("b");
  });
});
