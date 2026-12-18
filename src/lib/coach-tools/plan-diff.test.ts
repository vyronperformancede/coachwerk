import { describe, expect, it } from "vitest";
import { diffPlans, prescription, type DiffExercise, type DiffWeek } from "./plan-diff";

const ex = (id: string, o: Partial<DiffExercise> = {}): DiffExercise => ({ exercise_id: id, name: id, sets: 3, reps_min: 8, reps_max: 10, weight_kg: 60, duration_seconds: null, rest_seconds: 90, ...o });
const week = (days: DiffWeek["days"]): DiffWeek => ({ label: "", days });

describe("Plan-Änderungen", () => {
  it("findet neue, entfernte und geänderte Übungen", () => {
    const before = [week([{ day_index: 0, name: "Push", is_rest: false, exercises: [ex("bank"), ex("dips")] }])];
    const after = [week([{ day_index: 0, name: "Push", is_rest: false, exercises: [ex("bank", { weight_kg: 62.5, sets: 4 }), ex("schraeg")] }])];
    const d = diffPlans(before, after);
    expect(d.days).toHaveLength(1);
    expect(d.days[0].added).toEqual(["schraeg"]);
    expect(d.days[0].removed).toEqual(["dips"]);
    expect(d.days[0].changed[0].fields).toEqual(["sets", "weight"]);
  });
  it("neuer Trainingstag, Ruhetag und unverändert", () => {
    const base = [week([{ day_index: 0, name: "A", is_rest: false, exercises: [ex("x")] }, { day_index: 2, name: "", is_rest: true, exercises: [] }])];
    const more = [week([{ day_index: 0, name: "A", is_rest: false, exercises: [ex("x")] }, { day_index: 2, name: "B", is_rest: false, exercises: [ex("y")] }, { day_index: 4, name: "C", is_rest: false, exercises: [ex("z")] }])];
    const d = diffPlans(base, more);
    expect(d.days.map((x) => x.status)).toEqual(["restChanged", "added"]);
    expect(diffPlans(base, base).unchanged).toBe(true);
  });
  it("Kurzform der Vorgabe", () => {
    expect(prescription(ex("a", { weight_kg: 62.5 }), "de")).toBe("3 × 8–10 · 62,5 kg");
    expect(prescription(ex("a", { reps_min: null, reps_max: null, weight_kg: null, duration_seconds: 45 }), "de")).toBe("3 × 45 s");
  });
});
