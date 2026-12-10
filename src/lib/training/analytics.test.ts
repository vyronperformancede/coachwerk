import { describe, expect, it } from "vitest";
import { cappedIncrease, compareBlocks, computeStats, DEFAULT_RULE, estimate1rm, exerciseHistory, isoWeek, plannedVsActual, suggestProgression, type SetRow, type SessionRow } from "./analytics";

const sess = (id: string, day: string, extra: Partial<SessionRow> = {}): SessionRow => ({
  id, startedAt: `${day}T10:00:00Z`, finishedAt: `${day}T11:00:00Z`, pausedSeconds: 0, perceivedExertion: 7, status: "completed", ...extra,
});
const set = (sessionId: string, day: string, w: number | null, r: number | null, extra: Partial<SetRow> = {}): SetRow => ({
  sessionId, startedAt: `${day}T10:00:00Z`, exerciseId: "ex1", exerciseName: "Kniebeuge", muscle: "quadriceps", setType: "work",
  weightKg: w, reps: r, rpe: null, rir: null, completed: true, ...extra,
});

describe("estimate1rm", () => {
  it("nutzt Epley und begrenzt auf 1–12 Wdh.", () => {
    expect(estimate1rm(100, 1)).toBe(100);
    expect(estimate1rm(100, 10)).toBe(133.3);
    expect(estimate1rm(100, 13)).toBeNull();
    expect(estimate1rm(null, 5)).toBeNull();
  });
});

describe("isoWeek", () => {
  it("berechnet ISO-Wochen inkl. Jahreswechsel", () => {
    expect(isoWeek("2026-12-10")).toBe("2026-W50");
    expect(isoWeek("2027-01-01")).toBe("2026-W53");
    expect(isoWeek("2024-12-30")).toBe("2025-W01");
  });
});

describe("computeStats", () => {
  it("zählt nur abgeschlossene Arbeitssätze abgeschlossener Einheiten", () => {
    const sessions = [sess("a", "2026-12-01"), sess("b", "2026-12-08", { status: "abandoned" })];
    const sets = [
      set("a", "2026-12-01", 100, 5), set("a", "2026-12-01", 60, 10, { setType: "warmup" }),
      set("a", "2026-12-01", 100, 5, { completed: false }), set("b", "2026-12-08", 200, 5),
      set("a", "2026-12-01", 20, 10, { exerciseId: "ex2", exerciseName: "Curl", muscle: "biceps", rpe: 8 }),
    ];
    const s = computeStats(sessions, sets);
    expect(s.sessions).toBe(1);
    expect(s.totalSets).toBe(2);
    expect(s.totalReps).toBe(15);
    expect(s.totalVolumeKg).toBe(700);
    expect(s.totalMinutes).toBe(60);
    expect(s.avgRpe).toBe(8);
    expect(s.byMuscle.map((m) => m.muscle).sort()).toEqual(["biceps", "quadriceps"]);
    expect(s.records.find((r) => r.exerciseId === "ex1")?.bestE1rm).toBe(116.7);
    expect(s.perWeek).toHaveLength(1);
  });
});

describe("suggestProgression", () => {
  const plan = { sets: 3, repsMin: 8, repsMax: 12, weightKg: 60, rpe: 8, rir: 2 };
  const hist = (reps: number[], w = 60, extra: Partial<SetRow> = {}) =>
    exerciseHistory(reps.map((r) => set("s1", "2026-12-01", w, r, extra)), "ex1");

  it("doppelte Progression erhöht erst, wenn alle Sätze das obere Ende erreichen", () => {
    expect(suggestProgression(plan, hist([12, 12, 11]), DEFAULT_RULE).kind).toBe("hold");
    const s = suggestProgression(plan, hist([12, 12, 12]), DEFAULT_RULE);
    expect(s.kind).toBe("increase_weight");
    expect(s.after?.weightKg).toBe(62.5);
  });
  it("begrenzt Erhöhungen auf 10 %", () => {
    expect(cappedIncrease(10, 5)).toBe(11);
    expect(cappedIncrease(100, 5)).toBe(105);
  });
  it("wiederholungsbasiert verschiebt den Bereich", () => {
    const s = suggestProgression(plan, hist([12, 12, 12]), { ...DEFAULT_RULE, method: "reps", repStep: 2 });
    expect(s.after).toMatchObject({ repsMin: 10, repsMax: 14 });
  });
  it("RIR- und RPE-basiert reagieren auf Abweichung vom Ziel", () => {
    expect(suggestProgression(plan, hist([10, 10, 10], 60, { rir: 4 }), { ...DEFAULT_RULE, method: "rir" }).kind).toBe("increase_weight");
    expect(suggestProgression(plan, hist([10, 10, 10], 60, { rir: 0 }), { ...DEFAULT_RULE, method: "rir" }).kind).toBe("decrease_weight");
    expect(suggestProgression(plan, hist([10, 10, 10], 60, { rpe: 9.5 }), { ...DEFAULT_RULE, method: "rpe" }).kind).toBe("decrease_weight");
    expect(suggestProgression(plan, hist([10, 10, 10], 60, { rpe: 8 }), { ...DEFAULT_RULE, method: "rpe" }).kind).toBe("hold");
  });
  it("erkennt Plateaus und schlägt Deload vor", () => {
    const rows: SetRow[] = [];
    const days = ["2026-11-01", "2026-11-03", "2026-11-05", "2026-11-07", "2026-11-09"];
    days.forEach((d, i) => rows.push(set(`s${i}`, d, i === 0 ? 100 : 95, 5)));
    const s = suggestProgression(plan, exerciseHistory(rows, "ex1"), DEFAULT_RULE);
    expect(s.kind).toBe("deload");
    expect(s.plateau).toBe(true);
    expect(s.after?.weightKg).toBe(85.5);
  });
  it("ohne Daten kein Vorschlag", () => {
    expect(suggestProgression(plan, [], DEFAULT_RULE).kind).toBe("no_data");
  });
});

describe("Vergleiche", () => {
  it("Soll-Ist und Blockvergleich", () => {
    const h = exerciseHistory([set("s", "2026-12-01", 60, 10), set("s", "2026-12-01", 60, 8)], "ex1");
    expect(plannedVsActual({ sets: 3, repsMin: 8, repsMax: 12, weightKg: 60, rpe: null, rir: null }, h[0])).toMatchObject({ doneSets: 2, avgReps: 9, topWeight: 60, plannedReps: "8–12" });
    const a = computeStats([sess("a", "2026-12-01")], [set("a", "2026-12-01", 100, 5)]);
    const b = computeStats([sess("b", "2026-12-08")], [set("b", "2026-12-08", 100, 5), set("b", "2026-12-08", 100, 5)]);
    expect(compareBlocks(a, b).volumeKg.diffPct).toBe(100);
  });
});
