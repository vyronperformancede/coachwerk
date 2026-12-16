import { describe, expect, it } from "vitest";
import {
  adjustedSets, baselineFor, formatSleep, hrvLevel, lightFor, median, parseDurationMinutes, parseNumbers, recoveryFor, recoveryHistory, rhrLevel, sleepLevel,
  type RecoveryLog,
} from "./score";

const day = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
const log = (d: number, hrv: number | null, rhr: number | null, sleep: number | null): RecoveryLog => ({ log_date: day(d), hrv_ms: hrv, resting_hr: rhr, sleep_minutes: sleep });
// Eine Woche normaler Werte: HRV 60, Ruhepuls 52, 7:30 h Schlaf
const week = [1, 2, 3, 4, 5, 6, 7].map((d) => log(d, 60, 52, 450));

describe("Grundwerte", () => {
  it("median", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it("eigener Durchschnitt erst ab 4 Tagen, nur Tage davor", () => {
    expect(baselineFor(week.slice(0, 3), day(4))).toMatchObject({ hrv: null, rhr: null, days: 3 });
    expect(baselineFor([...week, log(8, 10, 90, 100)], day(8))).toMatchObject({ hrv: 60, rhr: 52, sleep: 450, days: 7 });
  });
  it("Signale", () => {
    expect(hrvLevel(57, 60)).toBe(0);
    expect(hrvLevel(53, 60)).toBe(1);
    expect(hrvLevel(48, 60)).toBe(2);
    expect(rhrLevel(55, 52)).toBe(0);
    expect(rhrLevel(58, 52)).toBe(1);
    expect(rhrLevel(61, 52)).toBe(2);
    expect(sleepLevel(430)).toBe(0);
    expect(sleepLevel(370)).toBe(1);
    expect(sleepLevel(300)).toBe(2);
  });
  it("Ampelregel", () => {
    const s = (...levels: (0 | 1 | 2)[]) => levels.map((level) => ({ metric: "hrv" as const, level, value: null, baseline: null }));
    expect(lightFor(s(0, 0, 1))).toBe("green");
    expect(lightFor(s(1, 1))).toBe("yellow");
    expect(lightFor(s(2))).toBe("yellow");
    expect(lightFor(s(2, 1))).toBe("red");
    expect(lightFor(s(1, 1, 1, 1))).toBe("red");
    expect(lightFor(s(1, 1, 1))).toBe("yellow");
  });
});

describe("recoveryFor", () => {
  it("ohne Werte heute: keine Ampel", () => {
    expect(recoveryFor(null, week, day(8)).light).toBeNull();
  });
  it("gute Nacht: grün", () => {
    const r = recoveryFor(log(8, 62, 51, 460), week, day(8));
    expect(r).toMatchObject({ light: "green", points: 0, learning: false });
    expect(r.signals.map((x) => x.metric)).toEqual(["hrv", "rhr", "sleep"]);
  });
  it("HRV deutlich unten und Puls erhöht: rot", () => {
    expect(recoveryFor(log(8, 45, 59, 450), week, day(8)).light).toBe("red");
  });
  it("kurze Nacht allein: gelb", () => {
    expect(recoveryFor(log(8, 60, 52, 320), week, day(8)).light).toBe("yellow");
  });
  it("kurze Nacht und schlechte Tagesform: rot", () => {
    expect(recoveryFor(log(8, 60, 52, 320), week, day(8), { energy: 2, sleep: null }).light).toBe("red");
  });
  it("Lernphase: nur Schlaf zählt", () => {
    const r = recoveryFor(log(3, 30, 80, 460), week.slice(0, 2), day(3));
    expect(r).toMatchObject({ light: "green", learning: true });
    expect(r.signals.map((x) => x.metric)).toEqual(["sleep"]);
  });
  it("Verlauf", () => {
    const h = recoveryHistory([...week, log(8, 45, 59, 450)], day(8), 3);
    expect(h).toEqual([{ date: day(6), light: "green" }, { date: day(7), light: "green" }, { date: day(8), light: "red" }]);
    expect(recoveryHistory([], day(8), 2)).toEqual([{ date: day(7), light: null }, { date: day(8), light: null }]);
  });
});

describe("Trainingsanpassung und Format", () => {
  it("Sätze", () => {
    expect(adjustedSets(4, 1)).toBe(3);
    expect(adjustedSets(1, 1)).toBe(1);
    expect(adjustedSets(3, 0)).toBe(3);
  });
  it("Schlaf", () => {
    expect(formatSleep(440)).toBe("7:20 h");
    expect(formatSleep(305)).toBe("5:05 h");
  });
});

describe("Werte vom Kurzbefehl", () => {
  it("Zahlen aus Text und Listen", () => {
    expect(parseNumbers(52)).toEqual([52]);
    expect(parseNumbers("52 ms")).toEqual([52]);
    expect(parseNumbers("48,5\n61\n55 ms")).toEqual([48.5, 61, 55]);
    expect(parseNumbers(["50", 60])).toEqual([50, 60]);
    expect(parseNumbers("abc")).toEqual([]);
    expect(parseNumbers(null)).toEqual([]);
  });
  it("Schlafdauer", () => {
    expect(parseDurationMinutes("7 hr 20 min")).toBe(440);
    expect(parseDurationMinutes("7:20")).toBe(440);
    expect(parseDurationMinutes("7 Std. 5 Min.")).toBe(425);
    expect(parseDurationMinutes(7.5)).toBe(450);
    expect(parseDurationMinutes("7,5")).toBe(450);
    expect(parseDurationMinutes(445)).toBe(445);
    expect(parseDurationMinutes(26_400)).toBe(440);
    // Schlafphasen als Liste in Minuten bzw. Sekunden
    expect(parseDurationMinutes("95\n120\n15\n210")).toBe(440);
    expect(parseDurationMinutes([5700, 7200, 900, 12600])).toBe(440);
    expect(parseDurationMinutes(["1 hr 35 min", "2 hr", "15 min"])).toBe(230);
    expect(parseDurationMinutes("")).toBeNull();
    expect(parseDurationMinutes(undefined)).toBeNull();
  });
});
