import { describe, expect, it } from "vitest";
import {
  addDays, applyCycleKcal, averageCycleLength, cycleAdvice, cyclePhase, daysBetween, lighterWeight, periodStarts, phaseBoundaries, phaseForDay,
  type CycleSettingsLite,
} from "./phase";

const settings = (over: Partial<CycleSettingsLite> = {}): CycleSettingsLite => ({
  cycle_type: "natural", avg_cycle_length: 28, period_length: 5, last_period_start: null,
  adapt_training: true, adapt_nutrition: true, luteal_kcal: 150, sync_consent_at: "2026-12-01T00:00:00Z", ...over,
});
const bleed = (start: string, days = 4) => Array.from({ length: days }, (_, i) => ({ entry_date: addDays(start, i), flow: "medium" }));

describe("Datumshilfen", () => {
  it("rechnet Tage über Monatsgrenzen", () => {
    expect(daysBetween("2026-01-30", "2026-02-02")).toBe(3);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("periodStarts", () => {
  it("fasst Blutungstage zu Perioden zusammen und ignoriert Schmierblutung", () => {
    const entries = [...bleed("2026-10-01"), { entry_date: "2026-10-15", flow: "spotting" }, ...bleed("2026-10-29"), ...bleed("2026-11-27")];
    expect(periodStarts(entries)).toEqual(["2026-10-01", "2026-10-29", "2026-11-27"]);
  });
  it("ein Tag ohne Eintrag mitten in der Periode startet keine neue", () => {
    expect(periodStarts([{ entry_date: "2026-10-01", flow: "heavy" }, { entry_date: "2026-10-04", flow: "light" }])).toEqual(["2026-10-01"]);
  });
});

describe("averageCycleLength", () => {
  it("mittelt plausible Abstände", () => {
    expect(averageCycleLength(["2026-10-01", "2026-10-29", "2026-11-28"], 30)).toEqual({ length: 29, measured: 2 });
  });
  it("nimmt die Angabe ohne Messung und begrenzt sie", () => {
    expect(averageCycleLength(["2026-10-01"], 60)).toEqual({ length: 45, measured: 0 });
    expect(averageCycleLength(["2026-10-01", "2026-10-08"], 30)).toEqual({ length: 30, measured: 0 });
  });
});

describe("Phasen", () => {
  it("28-Tage-Zyklus: Eisprung an Tag 14", () => {
    const { ovulationDay, boundaries } = phaseBoundaries(28, 5);
    expect(ovulationDay).toBe(14);
    expect(boundaries.map((b) => [b.phase, b.from, b.to])).toEqual([
      ["menstrual", 1, 5], ["follicular", 6, 12], ["ovulatory", 13, 15], ["luteal", 16, 28],
    ]);
    expect(phaseForDay(1, 28, 5)).toBe("menstrual");
    expect(phaseForDay(10, 28, 5)).toBe("follicular");
    expect(phaseForDay(14, 28, 5)).toBe("ovulatory");
    expect(phaseForDay(20, 28, 5)).toBe("luteal");
    expect(phaseForDay(31, 28, 5)).toBe("luteal");
  });
  it("kurzer Zyklus behält eine Follikelphase", () => {
    const { ovulationDay } = phaseBoundaries(21, 7);
    expect(ovulationDay).toBe(9);
  });
});

describe("cyclePhase", () => {
  it("ohne Einstellungen oder Daten keine Phase", () => {
    expect(cyclePhase(null, [], "2026-12-10").status).toBe("no_data");
    expect(cyclePhase(settings(), [], "2026-12-10").status).toBe("no_data");
  });
  it("hormonelle Verhütung: keine natürlichen Phasen", () => {
    expect(cyclePhase(settings({ cycle_type: "hormonal", last_period_start: "2026-12-01" }), [], "2026-12-10").status).toBe("not_applicable");
  });
  it("aus Einträgen", () => {
    const r = cyclePhase(settings(), [...bleed("2026-10-01"), ...bleed("2026-10-31"), ...bleed("2026-11-30")], "2026-12-20");
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.cycleLength).toBe(30);
    expect(r.cycleDay).toBe(21);
    expect(r.phase).toBe("luteal");
    expect(r.nextPeriod).toBe("2026-12-30");
    expect(r.measuredCycles).toBe(2);
  });
  it("manueller Periodenstart wird mitgezählt, ohne doppelt zu zählen", () => {
    const r = cyclePhase(settings({ last_period_start: "2026-12-02" }), bleed("2026-12-01"), "2026-12-05");
    expect(r.status === "ok" && r.cycleDay).toBe(5);
    const r2 = cyclePhase(settings({ last_period_start: "2026-12-08" }), [], "2026-12-10");
    expect(r2.status === "ok" && r2.phase).toBe("menstrual");
  });
  it("Einträge nach dem Tag zählen nicht", () => {
    const r = cyclePhase(settings(), [...bleed("2026-11-01"), ...bleed("2026-11-29")], "2026-11-20");
    expect(r.status === "ok" && r.lastStart).toBe("2026-11-01");
  });
  it("weit überfällig: Periode eintragen", () => {
    expect(cyclePhase(settings({ last_period_start: "2026-10-01" }), [], "2026-12-10").status).toBe("overdue");
  });
});

describe("cycleAdvice", () => {
  const at = (day: number, over: Partial<CycleSettingsLite> = {}) => {
    const s = settings({ last_period_start: "2026-12-01", ...over });
    return cycleAdvice(cyclePhase(s, [], addDays("2026-12-01", day - 1)), s);
  };
  it("je Phase", () => {
    expect(at(2)).toEqual({ intensity: "easy", lighterPct: 10, kcalDelta: 0, byWellbeing: false });
    expect(at(9)).toEqual({ intensity: "push", lighterPct: 0, kcalDelta: 0, byWellbeing: false });
    expect(at(14).intensity).toBe("push");
    expect(at(18)).toEqual({ intensity: "moderate", lighterPct: 0, kcalDelta: 150, byWellbeing: false });
    expect(at(26)).toEqual({ intensity: "moderate", lighterPct: 10, kcalDelta: 150, byWellbeing: false });
  });
  it("Kalorien nur, wenn eingeschaltet", () => {
    expect(at(18, { adapt_nutrition: false }).kcalDelta).toBe(0);
    expect(at(18, { luteal_kcal: 999 }).kcalDelta).toBe(300);
  });
  it("Tagesform geht vor", () => {
    const s = settings({ last_period_start: "2026-12-01" });
    const info = cyclePhase(s, [], "2026-12-09");
    expect(cycleAdvice(info, s, { entry_date: "2026-12-09", flow: null, wellbeing: 2 })).toMatchObject({ intensity: "easy", lighterPct: 10, byWellbeing: true });
    expect(cycleAdvice({ status: "not_applicable", lastStart: null }, s, { entry_date: "2026-12-09", flow: null, wellbeing: 1 }).intensity).toBe("easy");
    expect(cycleAdvice({ status: "not_applicable", lastStart: null }, s, null)).toEqual({ intensity: "normal", lighterPct: 0, kcalDelta: 0, byWellbeing: false });
  });
});

describe("Anpassungen", () => {
  it("Kalorien und Kohlenhydrate", () => {
    expect(applyCycleKcal({ kcal: 2000, carbs_g: 200, protein_g: 120 }, 150)).toEqual({ kcal: 2150, carbs_g: 238, protein_g: 120 });
    expect(applyCycleKcal({ kcal: null, carbs_g: 200 }, 150)).toEqual({ kcal: null, carbs_g: 200 });
    expect(applyCycleKcal({ kcal: 1800, carbs_g: null }, 100)).toEqual({ kcal: 1900, carbs_g: null });
  });
  it("leichtere Gewichte", () => {
    expect(lighterWeight(100, 10)).toBe(90);
    expect(lighterWeight(62.5, 10)).toBe(57.5);
    expect(lighterWeight(12, 10)).toBe(11);
    expect(lighterWeight(null, 10)).toBeNull();
    expect(lighterWeight(80, 0)).toBe(80);
  });
});
