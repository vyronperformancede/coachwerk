import { describe, expect, it } from "vitest";
import { bankAdj, bankBase, bankBoosted, bankDayMin, convertBankMin, typedOver, bankWeekStart, eyeballStats, flexMacros, inPause, parsePause, pauseDays, weekBank, weekdayOf } from "./smart";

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
  it("Extra-kcal am Samstag werden von den übrigen Tagen eingespart", () => {
    const b = weekBank(2000, week([null, null, null, null, null, null, null]), "2026-12-14", () => false, { boost: [null, null, null, null, null, 600, null] });
    expect(b.targets).toEqual([1900, 1900, 1900, 1900, 1900, 2600, 1900]);
    expect(b.budget).toBe(14000);
    expect(b.even).toBe(false);
  });
  it("Minus-Tage geben ihr Weniger an die automatischen Tage", () => {
    // Sa +600, So −300, Mo genau Tagesziel festgelegt: Di–Fr gleichen 300 aus
    const b = weekBank(2000, week([null, null, null, null, null, null, null]), "2026-12-14", () => false, { boost: [0, null, null, null, null, 600, -300] });
    expect(b.targets).toEqual([2000, 1930, 1930, 1930, 1930, 2600, 1700]);
    expect(b.budget).toBe(14000);
  });
  it("Pausentage zählen beim Ausgleich nicht mit", () => {
    const b = weekBank(2000, week([null, null, null, null, null, null, null]), "2026-12-14", (d) => d === "2026-12-14", { boost: [null, null, null, null, null, 500, null] });
    expect(b.targets).toEqual([null, 1900, 1900, 1900, 1900, 2500, 1900]);
  });
  it("verteilt im Trainings-Modus nur auf geplante Trainingstage", () => {
    // Mo–Do je 200 gespart, offen Fr/Sa/So, Training Fr + So
    const b = weekBank(2000, week([1800, 1800, 1800, 1800, null, null, null]), "2026-12-18", () => false, { mode: "training", trainingDays: [4, 6] });
    // Grundziel: Trainingstage +10 % (2200), Ruhetage gleichen aus (1920); Gespartes geht auf Fr/So
    expect(b.targets.slice(4)).toEqual([2440, 1920, 2440]);
    expect(b.perDay).toBe(2440);
  });
  it("Trainings-Modus ohne offene Trainingstage verteilt gleichmäßig", () => {
    const b = weekBank(2000, week([1800, 1800, 1800, 1800, null, null, null]), "2026-12-18", () => false, { mode: "training", trainingDays: [0] });
    expect(b.targets.slice(4)).toEqual([2270, 2270, 2270]);
    expect(b.even).toBe(true);
  });
  it("was auf Trainingstagen über 125 % ginge, bekommen die anderen Tage", () => {
    // Fr Training (Grundziel 2200, max 2750), übrige Tage 1967 (max 2458); Gespartes passt nicht ganz hinein
    const b = weekBank(2000, week([1500, 1500, 1500, 1500, null, null, null]), "2026-12-18", () => false, { mode: "training", trainingDays: [4] });
    expect(b.targets.slice(4)).toEqual([2750, 2460, 2460]);
    expect(b.capped).toBe(true);
  });
  it("zählt Gegessenes der ganzen Woche", () => {
    expect(weekBank(2000, week([1800, 2100, null, null, null, null, null]), "2026-12-16").eaten).toBe(3900);
  });
  it("Modus Trainingstage hebt Trainingstage schon im Grundziel an", () => {
    const b = weekBank(2000, week([null, null, null, null, null, null, null]), "2026-12-14", undefined, { mode: "training", trainingDays: [0] });
    expect(b.targets[0]).toBe(2200);
    expect(b.targets[1]).toBe(1970);
    const even = weekBank(2000, week([null, null, null, null, null, null, null]), "2026-12-14", undefined, { mode: "even", trainingDays: [0] });
    expect(even.targets[0]).toBe(2000);
  });
});

describe("bankBase", () => {
  it("ohne Festlegung überall das Tagesziel", () => {
    expect(bankBase(2100, [null, null, null, null, null, null, null])).toEqual([2100, 2100, 2100, 2100, 2100, 2100, 2100]);
    expect(bankBase(2100, undefined)).toEqual(Array(7).fill(2100));
  });
  it("begrenzt Abweichungen auf ±1500", () => {
    expect(bankAdj([5000], 0)).toBe(1500);
    expect(bankAdj([-5000], 0)).toBe(-1500);
    expect(bankAdj([null], 0)).toBeNull();
  });
  it("Trainingstage bekommen im Vorschlag mehr, Ruhetage gleichen aus", () => {
    const AUTO = [null, null, null, null, null, null, null];
    // 3 Trainingstage (Mo, Mi, Fr): je +10 %, 4 Ruhetage tragen zusammen −780
    const b = bankBase(2600, AUTO, undefined, [0, 2, 4]);
    expect(b[0]).toBe(2860);
    expect(b[1]).toBe(2405);
    expect(b.reduce((s, x) => s + x, 0)).toBeCloseTo(2600 * 7);
    // Festgelegter Trainingstag bleibt fest, die übrigen automatischen Tage verteilen weiter
    const f = bankBase(2600, [null, null, null, null, 400, null, null], undefined, [0, 4]);
    expect(f[4]).toBe(3000);
    expect(f.reduce((s, x) => s + x, 0)).toBeCloseTo(2600 * 7);
    expect(f[0]).toBeGreaterThan(f[1]);
    // Ruhetage sinken höchstens um 10 %
    const many = bankBase(2000, AUTO, undefined, [0, 1, 2, 3, 4, 5]);
    expect(many[6]).toBe(1800);
    expect(many.reduce((s, x) => s + x, 0)).toBeCloseTo(14000);
    // Nur Trainingstage oder keine: gleichmäßig
    expect(bankBase(2000, AUTO, undefined, [0, 1, 2, 3, 4, 5, 6])).toEqual(Array(7).fill(2000));
  });
  it("erkennt festgelegte Abweichungen", () => {
    expect(bankBoosted([0, null, null, null, null, null, null])).toBe(false);
    expect(bankBoosted([null, null, -200, null, null, null, null])).toBe(true);
  });
});

describe("Wochenkonto-Untergrenze", () => {
  it("Standard 60 %, sonst Prozent oder kcal", () => {
    expect(bankDayMin(2600, "pct", null)).toBe(1560);
    expect(bankDayMin(2600, "pct", 50)).toBe(1300);
    expect(bankDayMin(2600, "kcal", 1200)).toBe(1200);
  });
  it("rechnet beim Umschalten um und bleibt im Bereich", () => {
    expect(convertBankMin(2600, "pct", "kcal", 50)).toBe(1300);
    expect(convertBankMin(2600, "kcal", "pct", 1300)).toBe(50);
    expect(convertBankMin(2600, "kcal", "pct", 500)).toBe(30);
    expect(convertBankMin(null, "pct", "kcal", 50)).toBeNull();
    expect(convertBankMin(2600, "pct", "pct", 70)).toBe(70);
  });
});

describe("typedOver", () => {
  it("erste Eingabe ersetzt den alten Wert, egal wo der Cursor steht", () => {
    expect(typedOver("2600", "26003")).toBe("3");
    expect(typedOver("2600", "32600")).toBe("3");
    expect(typedOver("2600", "26300")).toBe("3");
    expect(typedOver("2600", "3")).toBe("3");
    expect(typedOver("2600", "260")).toBe("260");
    expect(typedOver("", "3")).toBe("3");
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

describe("Wochenstart und Makros", () => {
  it("Wochentag und Wochenstart", () => {
    expect(weekdayOf("2026-12-18")).toBe(4);
    expect(bankWeekStart("2026-12-18")).toBe("2026-12-14");
    expect(bankWeekStart("2026-12-18", 4)).toBe("2026-12-18");
    expect(bankWeekStart("2026-12-17", 4)).toBe("2026-12-11");
  });
  it("Protein bleibt fix, KH und Fett gleichen aus", () => {
    const m = flexMacros({ kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 67 }, 2400);
    expect(m.protein_g).toBe(150);
    expect(m.carbs_g! * 4 + m.fat_g! * 9 + 600).toBeGreaterThan(2390);
    expect(m.carbs_g).toBeGreaterThan(200);
  });
  it("ohne fixes Protein wird alles skaliert", () => {
    expect(flexMacros({ kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 }, 1000, false)).toEqual({ protein_g: 75, carbs_g: 100, fat_g: 30 });
  });
});
