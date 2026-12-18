import { describe, expect, it } from "vitest";
import { buildChains, nextInChain, wouldCycle, type HabitPlan } from "./habit-chains";

const p = (habit_id: string, after_habit_id: string | null, cue: string | null = null): HabitPlan => ({ habit_id, after_habit_id, cue });

describe("Gewohnheits-Ketten", () => {
  it("bildet Ketten in Reihenfolge", () => {
    expect(buildChains(["a", "b", "c", "d"], [p("b", "a"), p("c", "b")])).toEqual([["a", "b", "c"]]);
  });
  it("ignoriert unbekannte und Einzelglieder", () => {
    expect(buildChains(["a", "b"], [p("b", "x"), p("a", null, "Kaffee")])).toEqual([]);
  });
  it("Verzweigung: nur die erste folgt", () => {
    expect(buildChains(["a", "b", "c"], [p("b", "a"), p("c", "a")])).toEqual([["a", "b"]]);
  });
  it("nächstes offenes Glied", () => {
    expect(nextInChain(["a", "b", "c"], (id) => id === "a")).toBe("b");
    expect(nextInChain(["a", "b"], () => true)).toBeNull();
  });
  it("erkennt Kreise", () => {
    const plans = [p("b", "a"), p("c", "b")];
    expect(wouldCycle("a", "c", plans)).toBe(true);
    expect(wouldCycle("d", "c", plans)).toBe(false);
    expect(wouldCycle("a", "a", [])).toBe(true);
  });
});
