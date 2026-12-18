import { describe, expect, it } from "vitest";
import { cookingSteps, cravingPattern, familyServings, macroPuzzle, profile, puzzleScore, scaleAmount, swapsFor, type PuzzleFood } from "./tools";

const f = (id: string, kcal: number, protein: number, carbs: number, fat: number): PuzzleFood => ({ id, name: id, unit: "g", per100: { kcal, protein, carbs, fat } });
const skyr = f("skyr", 63, 11, 4, 0.2);
const oats = f("oats", 370, 13, 59, 7);
const chicken = f("chicken", 110, 23, 0, 1.5);
const rice = f("rice", 130, 2.7, 28, 0.3);
const nuts = f("nuts", 600, 20, 10, 50);

describe("macroPuzzle", () => {
  it("fills protein-heavy rest with lean protein plus carbs", () => {
    const r = macroPuzzle({ kcal: 500, protein: 45, carbs: 60, fat: 5 }, [skyr, oats, chicken, rice, nuts]);
    expect(r.length).toBeGreaterThan(0);
    const ids = r[0].parts.map((p) => p.id);
    expect(ids.some((i) => i === "chicken" || i === "skyr")).toBe(true);
    expect(r[0].total.kcal).toBeLessThanOrEqual(560);
    expect(Math.abs(r[0].total.protein - 45)).toBeLessThan(12);
  });
  it("returns nothing for tiny rests and uses distinct foods", () => {
    expect(macroPuzzle({ kcal: 100, protein: 10, carbs: 5, fat: 2 }, [skyr])).toEqual([]);
    const r = macroPuzzle({ kcal: 600, protein: 40, carbs: 70, fat: 15 }, [skyr, oats, chicken, rice, nuts]);
    const all = r.flatMap((x) => x.parts.map((p) => p.id));
    expect(new Set(all).size).toBe(all.length);
  });
  it("punishes overshoot more than shortfall", () => {
    const t = { kcal: 400, protein: 30, carbs: 40, fat: 10 };
    expect(puzzleScore(t, { ...t, carbs: 50 })).toBeGreaterThan(puzzleScore(t, { ...t, carbs: 30 }));
  });
});

describe("swapsFor", () => {
  it("finds similar profile with same kcal", () => {
    const quark = f("quark", 67, 12, 4, 0.3);
    const s = swapsFor(skyr, 200, [quark, nuts, rice]);
    expect(s.map((x) => x.id)).toEqual(["quark"]);
    expect(Math.abs(s[0].macros.kcal - 126)).toBeLessThan(5);
    expect(profile(skyr.per100)[0]).toBeGreaterThan(0.6);
  });
});

describe("family and cooking", () => {
  it("scales servings", () => {
    expect(familyServings(2, 2)).toBe(3.2);
    expect(scaleAmount(200, 2, 3.2)).toBe(320);
    expect(scaleAmount(7, 4, 2)).toBe(3.5);
  });
  it("splits steps", () => {
    expect(cookingSteps("Wasser kochen.\nNudeln rein.\n\n3. Abgießen")).toEqual(["Wasser kochen.", "Nudeln rein.", "Abgießen"]);
    expect(cookingSteps("1. Schneiden 2. Braten 3. Servieren")).toEqual(["Schneiden", "Braten", "Servieren"]);
    expect(cookingSteps("Erst schneiden. Dann braten.")).toEqual(["Erst schneiden.", "Dann braten."]);
    expect(cookingSteps(null)).toEqual([]);
  });
});

describe("cravingPattern", () => {
  it("finds time of day and success rate", () => {
    const logs = [
      { loggedAt: "2026-12-10T20:00:00Z", kind: "sweet" as const, intensity: 8, afterIntensity: 4, outcome: "passed" as const },
      { loggedAt: "2026-12-11T19:30:00Z", kind: "sweet" as const, intensity: 7, afterIntensity: 5, outcome: "ate" as const },
      { loggedAt: "2026-12-12T09:00:00Z", kind: "salty" as const, intensity: 5, afterIntensity: 2, outcome: "swapped" as const },
    ];
    const p = cravingPattern(logs)!;
    expect(p.part).toBe("evening");
    expect(p.kind).toBe("sweet");
    expect(p.mastered).toBe(67);
    expect(p.drop).toBe(3);
    expect(cravingPattern(logs.slice(0, 2))).toBeNull();
  });
});
