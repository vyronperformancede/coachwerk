import { describe, expect, it } from "vitest";
import { comparison, customKey, testsSchema, trend, PRESET_TESTS } from ".";

describe("assessments", () => {
  it("trend respects direction", () => {
    expect(trend(10, 12, true)).toBe("better");
    expect(trend(10, 12, false)).toBe("worse");
    expect(trend(10, 10, true)).toBe("same");
    expect(trend(null, 10, true)).toBeNull();
  });
  it("comparison sorts by date and skips gaps", () => {
    const tests = [{ key: "pushups", label: "Liegestütze", category: "strength" as const, unit: "reps", higher_is_better: true }];
    const rows = comparison(tests, [
      { id: "b", date: "2026-03-01", results: { pushups: 25 } },
      { id: "a", date: "2026-01-01", results: { pushups: 20 } },
      { id: "c", date: "2026-02-01", results: {} },
    ]);
    expect(rows[0].values.map((v) => v.value)).toEqual([20, null, 25]);
    expect(rows[0].values[2]).toMatchObject({ delta: 5, trend: "better" });
    expect(rows[0].total).toEqual({ delta: 5, trend: "better" });
  });
  it("custom keys are unique and valid", () => {
    const taken = new Set<string>();
    const a = customKey("Hüft-Rotation", taken), b = customKey("Hüft-Rotation", taken);
    expect(a).not.toBe(b);
    expect(testsSchema.safeParse([{ key: a, label: "x", category: "custom", unit: "cm", higher_is_better: true }]).success).toBe(true);
    expect(new Set(PRESET_TESTS.map((p) => p.key)).size).toBe(PRESET_TESTS.length);
  });
});
