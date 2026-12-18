import { describe, expect, it } from "vitest";
import { comebackState, ghostScore, parseTravelEquipment, pickTravelSwap, shortWorkout } from "./modes";
import type { TrackerExercise, TrackerSet } from "./tracker-model";

const set = (set_type: TrackerSet["set_type"], extra: Partial<TrackerSet> = {}): TrackerSet => ({
  id: crypto.randomUUID(), set_type, weight_kg: 50, reps: 10, rpe: null, rir: null, duration_seconds: null, distance_m: null, completed: false, completed_at: null, ...extra,
});
const ex = (key: string, group_key = "", sets = [set("warmup"), set("work"), set("work"), set("work")]): TrackerExercise => ({
  key, exercise_id: key, name: key, measure: "reps_weight", planned_exercise_id: null, group_key, rest_seconds: 120, target: "", notes: "", skipped: false, sets,
});

describe("shortWorkout", () => {
  it("nimmt 3 Übungen, 2 Arbeitssätze, ohne Aufwärmen, max. 60 s Pause", () => {
    const r = shortWorkout([ex("a"), ex("b"), ex("c"), ex("d")], []);
    expect(r.exercises.map((e) => e.key)).toEqual(["a", "b", "c"]);
    expect(r.exercises.every((e) => e.sets.length === 2 && e.sets.every((s) => s.set_type === "work"))).toBe(true);
    expect(r.exercises[0].rest_seconds).toBe(60);
  });
  it("lässt Zirkel weg, wenn es normale Übungen gibt", () => {
    const r = shortWorkout([ex("a", "A"), ex("b")], [{ key: "A", mode: "circuit", rounds: 4 } as never]);
    expect(r.exercises.map((e) => e.key)).toEqual(["b"]);
    expect(r.circuits).toEqual([]);
  });
  it("kürzt einen reinen Zirkel auf 2 Runden", () => {
    const r = shortWorkout([ex("a", "A", [set("work"), set("work"), set("work")])], [{ key: "A", mode: "circuit", rounds: 3 } as never]);
    expect(r.circuits[0].rounds).toBe(2);
    expect(r.exercises[0].sets).toHaveLength(2);
  });
});

describe("comebackState", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  it("kein Plan ohne Trainings oder ohne Pause", () => {
    expect(comebackState([], now)).toBeNull();
    expect(comebackState([ago(2), ago(5), ago(8)], now)).toBeNull();
  });
  it("Pause bis heute: erstes Training −30 %", () => {
    expect(comebackState([ago(20), ago(23)], now)).toMatchObject({ done: 0, pct: 30, pauseDays: 20 });
  });
  it("nach 2 Trainings seit dem Wiedereinstieg: −20 %", () => {
    expect(comebackState([ago(1), ago(3), ago(30)], now)).toMatchObject({ done: 2, pct: 20 });
  });
  it("Plan endet nach 5 Trainings oder 14 Tagen", () => {
    expect(comebackState([ago(1), ago(2), ago(3), ago(4), ago(5), ago(40)], now)).toBeNull();
    expect(comebackState([ago(1), ago(10), ago(15), ago(40)], now)).toBeNull();
  });
});

describe("Reise-Modus", () => {
  it("liest Geräte aus der URL, Körpergewicht immer dabei", () => {
    expect(parseTravelEquipment("dumbbell,foo")).toEqual(["bodyweight", "dumbbell"]);
    expect(parseTravelEquipment("")).toBeNull();
  });
  it("tauscht nur fehlende Geräte, gleicher Muskel, ähnliche Schwierigkeit", () => {
    const bench = { id: "1", primary_muscle: "chest", equipment: "barbell", difficulty: 2, measure: "reps_weight" };
    const c = [
      { id: "2", primary_muscle: "chest", equipment: "bodyweight", difficulty: 1, measure: "reps", name: "Liegestütz" },
      { id: "3", primary_muscle: "chest", equipment: "dumbbell", difficulty: 2, measure: "reps_weight", name: "KH-Bankdrücken" },
      { id: "4", primary_muscle: "back", equipment: "dumbbell", difficulty: 2, measure: "reps_weight", name: "Rudern" },
    ];
    expect(pickTravelSwap(bench, ["bodyweight", "dumbbell"], c)?.id).toBe("3");
    expect(pickTravelSwap(bench, ["bodyweight"], c)?.id).toBe("2");
    expect(pickTravelSwap({ ...bench, equipment: "dumbbell" }, ["dumbbell"], c)).toBeNull();
  });
});

describe("ghostScore", () => {
  it("vergleicht abgehakte Arbeitssätze mit damals", () => {
    const today = [{ exercise_id: "a", sets: [
      { ...set("warmup"), completed: true },
      { ...set("work", { weight_kg: 60 }), completed: true },
      { ...set("work", { weight_kg: 50 }), completed: true },
      { ...set("work", { weight_kg: 40 }), completed: false },
    ] }];
    const ghost = { a: { sets: [{ weight_kg: 50, reps: 10, duration_seconds: null, distance_m: null }, { weight_kg: 50, reps: 10, duration_seconds: null, distance_m: null }] } };
    expect(ghostScore(today, ghost)).toEqual({ ahead: 1, even: 1, behind: 0, myVolume: 1100, ghostVolume: 1000 });
  });
});
