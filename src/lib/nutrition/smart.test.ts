import { describe, expect, it } from "vitest";
import { eyeballStats, inPause, parsePause, pauseDays, weekBank } from "./smart";

const week = (kcals: (number | null)[]) => kcals.map((k, i) => ({ date: `2026-12-${14 + i}`, kcal: k ?? 0, count: k == null ? 0 : 3 }));

describe("weekBank", () => {
  it("verteilt Gespartes auf die restlichen Tage", () => {
    // Mo–Do je 200 kcal unter 2000, heute Fr
    const b = weekBank(2000, week([1800, 1800, 1800, 1800, null, null, null]), "2026-12-18");
    expect(b).toMatchObject({ budget: 14000, balance: 800, daysLeft: 3, perDay: 2270, capped: false, missing: 0 });
    expect(b.perDayBalance.slice(0, 5)).toEqual([200, 200, 200, 200, null]);
  });
  it("begrenzt den Vorschlag auf 80–125 %", () => {
    const b = weekBank(2000, week([3500, 3500, 3500, 3500, 3500, 3500, null]), "2026-12-20");
    expect(b.perDay).toBe(1600);
    expect(b.capped).toBe(true);
  });
  it("nicht erfasste und Pausentage zählen nicht", () => {
    const b = weekBank(2000, week([null, 1500, 2000, 2000, null, null, null]), "2026-12-18", (d) => d === "2026-12-16");
    expect(b).toMatchObject({ balance: 500, missing: 1, budget: 12000 });
  });
});

describe("eyeballStats", () => {
  it("mittlere Abweichung und Treffer", () => {
    const s = eyeballStats([{ at: "", guess: 110, actual: 100 }, { at: "", guess: 70, actual: 100 }]);
    expect(s).toMatchObject({ count: 2, avgError: 20, hits: 1, recentError: null });
  });
  it("vergleicht erste und letzte 10 ab 20 Schätzungen", () => {
    const log = [...Array.from({ length: 10 }, () => ({ at: "", guess: 150, actual: 100 })), ...Array.from({ length: 10 }, () => ({ at: "", guess: 105, actual: 100 }))];
    expect(eyeballStats(log)).toMatchObject({ earlyError: 50, recentError: 5 });
  });
});

describe("Tracking-Pause", () => {
  it("erkennt Tage in der Pause", () => {
    const p = parsePause({ pause_from: "2026-12-20", pause_until: "2026-12-27", pause_mode: "weigh" });
    expect(inPause(p, "2026-12-24")).toBe(true);
    expect(inPause(p, "2026-12-28")).toBe(false);
    expect(parsePause({ pause_from: "2026-12-20", pause_until: "2026-12-27", pause_mode: "x" })).toBeNull();
    expect(pauseDays("2026-12-20", "2026-12-27")).toBe(8);
  });
});
