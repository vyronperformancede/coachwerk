import { describe, expect, it } from "vitest";
import { warmupSets } from "./warmup";

describe("warmupSets", () => {
  it("baut für schwere Sätze eine vollständige Rampe mit leerer Stange", () => {
    expect(warmupSets(100)).toEqual([
      { kg: 20, reps: 10 }, { kg: 40, reps: 5 }, { kg: 60, reps: 3 }, { kg: 80, reps: 2 }, { kg: 90, reps: 1 },
    ]);
  });
  it("rundet auf 2,5 kg und bleibt unter dem Arbeitsgewicht", () => {
    const sets = warmupSets(72.5);
    expect(sets.map((x) => x.kg)).toEqual([20, 30, 42.5, 57.5]);
    expect(sets.every((x) => x.kg < 72.5)).toBe(true);
  });
  it("kommt bei leichten Gewichten mit wenigen Stufen aus", () => {
    expect(warmupSets(25)).toEqual([{ kg: 20, reps: 8 }]);
    expect(warmupSets(20)).toEqual([]);
  });
  it("lässt ohne Stange den Stangen-Satz weg (Kurzhantel, Maschine)", () => {
    expect(warmupSets(40, 0)).toEqual([{ kg: 20, reps: 6 }, { kg: 30, reps: 3 }]);
  });
  it("liefert nichts bei ungültigen Werten", () => {
    expect(warmupSets(0)).toEqual([]);
    expect(warmupSets(Number.NaN)).toEqual([]);
  });
});
