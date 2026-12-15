import { describe, expect, it } from "vitest";
import {
  applyWalk, circuitListSchema, completeStep, emomState, nextCircuitKey, nextStep, normalizeCircuit, plannedSeconds, runResult, startRun, walk,
  type CircuitConfig,
} from "./circuit";

const classic: CircuitConfig = { key: "A", mode: "circuit", rounds: 2, rest_exercise_s: 10, rest_round_s: 60, time_cap_s: null, interval_s: null };

describe("circuit config", () => {
  it("normalizes values and mode-specific fields", () => {
    const c = normalizeCircuit({ key: "a!", mode: "amrap", rounds: 99, rest_exercise_s: -5, time_cap_s: 10, interval_s: 30 });
    expect(c).toEqual({ key: "A", mode: "amrap", rounds: 20, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: 60, interval_s: null });
    expect(normalizeCircuit({ key: "B", mode: "emom" }).interval_s).toBe(60);
  });
  it("rejects duplicate keys and missing mode fields", () => {
    expect(circuitListSchema.safeParse([classic, classic]).success).toBe(false);
    expect(circuitListSchema.safeParse([{ ...classic, mode: "amrap" }]).success).toBe(false);
    expect(circuitListSchema.safeParse([classic]).success).toBe(true);
  });
  it("finds the next free group letter", () => {
    expect(nextCircuitKey(["A", "b"])).toBe("C");
  });
  it("computes planned duration", () => {
    expect(plannedSeconds(classic, [40, 40, 40])).toBe(2 * (120 + 20) + 60);
    expect(plannedSeconds(classic, [40, null])).toBeNull();
    expect(plannedSeconds({ ...classic, mode: "emom", interval_s: 60, rounds: 5 }, [null, null])).toBe(600);
  });
});

describe("circuit flow", () => {
  it("steps through exercises, rests and rounds and ends after the last round", () => {
    expect(nextStep(classic, 2, { round: 0, ex: 0, phase: "work" })).toEqual({ round: 0, ex: 0, phase: "rest_exercise" });
    expect(nextStep(classic, 2, { round: 0, ex: 1, phase: "work" })).toEqual({ round: 0, ex: 1, phase: "rest_round" });
    expect(nextStep(classic, 2, { round: 1, ex: 1, phase: "work" })).toBeNull();
  });

  it("advances timed steps from the anchor and records round times", () => {
    const run = startRun(0);
    // 2 Übungen à 30 s, 10 s Pause dazwischen, 60 s Rundenpause
    const w = walk(classic, [30, 30], run, 75);
    expect(w.completed.map((c) => [c.round, c.ex])).toEqual([[0, 0], [0, 1]]);
    expect(w.step).toEqual({ round: 0, ex: 1, phase: "rest_round" });
    const next = applyWalk(classic, 2, run, w);
    expect(next.roundEnds).toEqual([70]);
    const end = walk(classic, [30, 30], next, 500);
    expect(end.done).toBe(true);
    const fin = applyWalk(classic, 2, next, end);
    expect(fin.finishedAt).toBe(200);
    expect(runResult(classic, 2, fin, 500)).toMatchObject({ rounds_completed: 2, total_seconds: 200, round_seconds: [70, 130] });
  });

  it("waits for 'done' on rep-based exercises", () => {
    let run = startRun(0);
    const w = walk(classic, [null, null], run, 100);
    expect(w.step).toEqual({ round: 0, ex: 0, phase: "work" });
    run = completeStep(classic, 2, run, w.step!, 25);
    expect(run.anchor).toEqual({ round: 0, ex: 0, phase: "rest_exercise" });
    expect(walk(classic, [null, null], run, 40).step).toEqual({ round: 0, ex: 1, phase: "work" });
  });

  it("AMRAP loops until the time cap and counts partial rounds", () => {
    const amrap: CircuitConfig = { key: "A", mode: "amrap", rounds: 1, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: 120, interval_s: null };
    let run = startRun(0);
    let t = 0;
    for (let i = 0; i < 7; i++) {
      t += 15;
      const w = walk(amrap, [null, null, null], run, t);
      run = completeStep(amrap, 3, run, w.step!, t);
    }
    expect(run.roundEnds).toEqual([45, 90]);
    const end = walk(amrap, [null, null, null], run, 130);
    expect(end.done).toBe(true);
    run = applyWalk(amrap, 3, run, end);
    expect(runResult(amrap, 3, run, 130)).toMatchObject({ rounds_completed: 2, extra_exercises: 1, total_seconds: 120 });
  });

  it("EMOM runs on the clock", () => {
    const emom: CircuitConfig = { key: "A", mode: "emom", rounds: 3, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: null, interval_s: 60 };
    expect(emomState(emom, 2, 0)).toMatchObject({ index: 0, round: 0, ex: 0, remaining: 60 });
    expect(emomState(emom, 2, 61)).toMatchObject({ index: 1, round: 0, ex: 1, remaining: 59 });
    expect(emomState(emom, 2, 125)).toMatchObject({ round: 1, ex: 0 });
    expect(emomState(emom, 2, 360).done).toBe(true);
    const run = { ...startRun(0), finishedAt: 360 };
    expect(runResult(emom, 2, run, 400)).toMatchObject({ rounds_completed: 3, total_seconds: 360, round_seconds: [120, 120, 120] });
  });
});
