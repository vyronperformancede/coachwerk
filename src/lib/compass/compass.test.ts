import { describe, expect, it } from "vitest";
import type { SessionRow, SetRow } from "@/lib/training/analytics";
import {
  adjustWeight, balanceTargets, bestTrainingTime, dayForm, limitHits, muscleBalance, soreMuscles, sorenessByExercise,
  strengthForecast, strengthPoints,
} from "./training";
import { mmss, racePlan } from "./race";
import { ROUTINES, routineSeconds, routineTimeline } from "./mobility";

const set = (p: Partial<SetRow>): SetRow => ({
  sessionId: "s1", startedAt: "2026-12-01T10:00:00Z", exerciseId: "ex", exerciseName: "Ex", muscle: "chest",
  setType: "work", weightKg: 100, reps: 5, rpe: null, rir: null, completed: true, ...p,
});
const many = (n: number, p: Partial<SetRow>) => Array.from({ length: n }, () => set(p));

describe("muscleBalance", () => {
  it("needs 20 work sets before judging", () => {
    expect(muscleBalance(many(10, { muscle: "chest" })).findings).toEqual([]);
  });
  it("finds push over pull and neglected groups", () => {
    const b = muscleBalance([...many(15, { muscle: "chest" }), ...many(3, { muscle: "back" }), ...many(6, { muscle: "quadriceps" }), ...many(2, { muscle: "glutes", setType: "warmup" })]);
    expect(b.sets.chest).toBe(15);
    expect(b.sets.glutes).toBe(0);
    const keys = b.findings.map((f) => f.key);
    expect(keys).toContain("pushPull");
    expect(keys).toContain("quadPosterior");
    expect(balanceTargets(b)).toEqual(expect.arrayContaining(["back", "hamstrings"]));
  });
});

describe("soreness", () => {
  it("learns soreness per exercise from logs 1–2 days later", () => {
    const sets = [
      set({ sessionId: "a", startedAt: "2026-12-01T10:00:00Z", exerciseId: "squat", muscle: "quadriceps" }),
      set({ sessionId: "b", startedAt: "2026-12-05T10:00:00Z", exerciseId: "squat", muscle: "quadriceps" }),
      set({ sessionId: "c", startedAt: "2026-12-09T10:00:00Z", exerciseId: "squat", muscle: "quadriceps" }),
    ];
    const logs = [
      { date: "2026-12-02", levels: { quadriceps: 3 as const } },
      { date: "2026-12-07", levels: { quadriceps: 1 as const } },
    ];
    const r = sorenessByExercise(sets, logs);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ exerciseId: "squat", avg: 2, count: 2 });
  });
  it("sore muscles are level 2 or more", () => {
    expect(soreMuscles({ chest: 1, back: 2, quadriceps: 3 })).toEqual(["back", "quadriceps"]);
    expect(soreMuscles(null)).toEqual([]);
  });
});

describe("bestTrainingTime", () => {
  it("finds the stronger slot", () => {
    const sessions: SessionRow[] = [];
    const sets: SetRow[] = [];
    for (let i = 0; i < 4; i++) {
      const m = `m${i}`; const e = `e${i}`;
      sessions.push({ id: m, startedAt: `2026-11-0${i + 1}T06:00:00Z`, finishedAt: null, pausedSeconds: 0, perceivedExertion: null, status: "completed" });
      sessions.push({ id: e, startedAt: `2026-11-1${i + 1}T18:00:00Z`, finishedAt: null, pausedSeconds: 0, perceivedExertion: null, status: "completed" });
      sets.push(set({ sessionId: m, weightKg: 90 }), set({ sessionId: e, weightKg: 100 }));
    }
    const r = bestTrainingTime(sessions, sets);
    expect(r.best).toBe("evening");
    expect(r.diff).toBeGreaterThan(2);
  });
  it("returns no verdict with too few sessions", () => {
    expect(bestTrainingTime([], []).best).toBeNull();
  });
});

describe("strengthForecast", () => {
  const pts = (vals: number[]) => vals.map((v, i) => ({ date: `2026-11-${String(1 + i * 7).padStart(2, "0")}`, e1rm: v }));
  it("projects a date for a rising trend", () => {
    const f = strengthForecast(pts([100, 102, 104, 106]), 120, "2026-11-22");
    expect(f.kind).toBe("date");
    if (f.kind === "date") { expect(f.perWeek).toBeCloseTo(2, 0); expect(f.date > "2026-11-22").toBe(true); }
  });
  it("handles reached, flat and too few", () => {
    expect(strengthForecast(pts([100, 102, 104, 106]), 100, "2026-11-22").kind).toBe("reached");
    expect(strengthForecast(pts([100, 100, 100, 100]), 120, "2026-11-22").kind).toBe("flat");
    expect(strengthForecast(pts([100, 101]), 120, "2026-11-22").kind).toBe("tooFew");
  });
  it("builds best e1RM per session", () => {
    const p = strengthPoints([set({ sessionId: "a", weightKg: 100, reps: 1 }), set({ sessionId: "a", weightKg: 90, reps: 5 })], "ex");
    expect(p).toEqual([{ date: "2026-12-01", e1rm: 105 }]);
  });
});

describe("dayForm autopilot", () => {
  it("suggests only from 3 % difference, capped at 10 %", () => {
    expect(dayForm({ weight: 100, reps: 5 }, { weight: 100, reps: 5 })).toBeNull();
    expect(dayForm({ weight: 100, reps: 8 }, { weight: 100, reps: 5 })?.percent).toBe(9);
    expect(dayForm({ weight: 150, reps: 5 }, { weight: 100, reps: 5 })?.percent).toBe(10);
    expect(dayForm({ weight: 80, reps: 5 }, { weight: 100, reps: 5 })?.percent).toBe(-10);
    expect(dayForm({ weight: 100, reps: 5 }, undefined)).toBeNull();
  });
  it("rounds to 1.25 kg steps", () => {
    expect(adjustWeight(100, 1.06)).toBe(106.25);
    expect(adjustWeight(60, 0.95)).toBe(57.5);
  });
});

describe("limitHits", () => {
  it("matches areas via primary and secondary muscles", () => {
    expect(limitHits(["knee", "wrist"], "quadriceps", ["glutes"])).toEqual(["knee"]);
    expect(limitHits(["lower_back"], "glutes", ["hamstrings"])).toEqual(["lower_back"]);
    expect(limitHits(["bogus", "neck"], "chest")).toEqual([]);
  });
});

describe("race and mobility", () => {
  it("splits add up to the target time", () => {
    const p = racePlan(90);
    expect(p.splits).toHaveLength(16);
    expect(Math.abs(p.splits.at(-1)!.cumulative - 5400)).toBeLessThan(10);
    expect(mmss(p.runPaceSecPerKm)).toBe("5:38");
    expect(mmss(3725)).toBe("1:02:05");
  });
  it("timeline doubles one-sided steps", () => {
    for (const r of ROUTINES) {
      expect(routineTimeline(r).reduce((a, s) => a + s.seconds, 0)).toBe(routineSeconds(r));
      expect(routineSeconds(r)).toBeGreaterThan(180);
    }
  });
});
