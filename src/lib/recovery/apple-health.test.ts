import { describe, expect, it } from "vitest";
import { aggregateRecoveryDays } from "./apple-health";

const day = (iso: string) => iso.slice(0, 10);

describe("aggregateRecoveryDays", () => {
  it("zählt Schlafphasen pro Nacht, nimmt die stärkste Quelle und ignoriert wach/im Bett", () => {
    const out = aggregateRecoveryDays({
      sleep: [
        { value: 0, startDate: "2026-12-17T23:00:00Z", endDate: "2026-12-18T02:00:00Z", sleepState: "deep", sourceId: "watch" },
        { value: 0, startDate: "2026-12-18T02:00:00Z", endDate: "2026-12-18T06:30:00Z", sleepState: "rem", sourceId: "watch" },
        { value: 0, startDate: "2026-12-18T03:00:00Z", endDate: "2026-12-18T03:20:00Z", sleepState: "awake", sourceId: "watch" },
        { value: 0, startDate: "2026-12-17T22:30:00Z", endDate: "2026-12-18T07:00:00Z", sleepState: "inBed", sourceId: "phone" },
        { value: 0, startDate: "2026-12-17T23:30:00Z", endDate: "2026-12-18T05:30:00Z", sleepState: "asleep", sourceId: "phone" },
      ],
      restingHr: [{ value: 52, startDate: "2026-12-18T08:00:00Z", endDate: "2026-12-18T08:00:00Z" }],
      hrv: [
        { value: 40, startDate: "2026-12-18T01:00:00Z", endDate: "2026-12-18T01:00:00Z" },
        { value: 60, startDate: "2026-12-18T03:00:00Z", endDate: "2026-12-18T03:00:00Z" },
        { value: 50, startDate: "2026-12-18T05:00:00Z", endDate: "2026-12-18T05:00:00Z" },
      ],
    }, day);
    expect(out).toEqual([{ date: "2026-12-18", sleep: 450, restingHr: 52, hrv: 50 }]);
  });

  it("verwirft unplausible Werte und leere Tage", () => {
    const out = aggregateRecoveryDays({
      sleep: [],
      restingHr: [{ value: 300, startDate: "2026-12-10T08:00:00Z", endDate: "2026-12-10T08:00:00Z" }],
      hrv: [{ value: 45.6, startDate: "2026-12-11T08:00:00Z", endDate: "2026-12-11T08:00:00Z" }],
    }, day);
    expect(out).toEqual([{ date: "2026-12-11", sleep: null, restingHr: null, hrv: 46 }]);
  });
});
