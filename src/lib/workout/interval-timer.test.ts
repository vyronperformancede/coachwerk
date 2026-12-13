import { describe, expect, it } from "vitest";
import { buildSchedule, normalizeConfig, snapshotAt, totalSeconds, DEFAULT_TIMER } from "./interval-timer";

describe("Intervall-Timer", () => {
  it("Tabata: 10 s Vorlauf, 8 × 20/10, ohne Pause nach der letzten Runde", () => {
    const s = buildSchedule(DEFAULT_TIMER.tabata);
    expect(totalSeconds(s)).toBe(10 + 8 * 20 + 7 * 10);
    expect(snapshotAt(s, 0)).toMatchObject({ phase: "prepare", remaining: 10 });
    expect(snapshotAt(s, 10)).toMatchObject({ phase: "work", round: 1, remaining: 20 });
    expect(snapshotAt(s, 30.5)).toMatchObject({ phase: "rest", round: 1, remaining: 10 });
    expect(snapshotAt(s, 9999)).toMatchObject({ phase: "done", round: 8, progress: 1 });
  });
  it("EMOM: jede Minute eine neue Runde", () => {
    const s = buildSchedule({ ...DEFAULT_TIMER.emom, rounds: 3, prepareSec: 0 });
    expect(totalSeconds(s)).toBe(180);
    expect(snapshotAt(s, 61)).toMatchObject({ phase: "work", round: 2, remaining: 59 });
  });
  it("AMRAP: ein Block über die Gesamtdauer", () => {
    const s = buildSchedule({ ...DEFAULT_TIMER.amrap, durationSec: 300 });
    expect(s.filter((x) => x.phase === "work")).toHaveLength(1);
    expect(snapshotAt(s, 10 + 299)).toMatchObject({ phase: "work", remaining: 1 });
  });
  it("begrenzt unsinnige Eingaben", () => {
    expect(normalizeConfig({ mode: "custom", rounds: 1000, workSec: -5, restSec: Number.NaN })).toMatchObject({ rounds: 99, workSec: 5, restSec: 0 });
  });
});
