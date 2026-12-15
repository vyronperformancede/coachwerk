import { describe, expect, it } from "vitest";
import { ownCircuitSchema, ownTarget, parseOwnExercises } from "./own-circuit";

const ex = (o: object = {}) => ({ exercise_id: "8d3e4a1c-1b2c-4d5e-8f90-123456789abc", reps: 10, seconds: null, ...o });
const config = { key: "A", mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 60, time_cap_s: null, interval_s: null };

describe("eigene Zirkel", () => {
  it("prüft Name, Schlüssel A und 2–12 Übungen", () => {
    expect(ownCircuitSchema.safeParse({ id: null, name: " Bauch ", config, exercises: [ex(), ex({ reps: null, seconds: 30 })] }).success).toBe(true);
    expect(ownCircuitSchema.safeParse({ id: null, name: "", config, exercises: [ex(), ex()] }).success).toBe(false);
    expect(ownCircuitSchema.safeParse({ id: null, name: "X", config, exercises: [ex()] }).success).toBe(false);
    expect(ownCircuitSchema.safeParse({ id: null, name: "X", config: { ...config, key: "B" }, exercises: [ex(), ex()] }).success).toBe(false);
    expect(ownCircuitSchema.safeParse({ id: null, name: "X", config, exercises: [ex({ seconds: 30 }), ex()] }).success).toBe(false);
  });

  it("liest gespeicherte Übungen tolerant und zeigt die Vorgabe", () => {
    expect(parseOwnExercises("x")).toEqual([]);
    const t = (k: string, v?: Record<string, string | number>) => `${k}:${JSON.stringify(v)}`;
    expect(ownTarget(t, { reps: 12, seconds: null })).toContain("circuit.tracker.reps");
    expect(ownTarget(t, { reps: null, seconds: 40 })).toContain("circuit.tracker.seconds");
    expect(ownTarget(t, { reps: null, seconds: null })).toBe("");
  });
});
