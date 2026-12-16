import { describe, expect, it } from "vitest";
import {
  cleanValues, countUp, defaultSelection, defaultWeek, isRunningWeek, isTeaserDay, parseSelection, pickWeek, sceneAlpha, sceneAt,
  scenesFor, totalSeconds, trendOf, volumeDisplay, weekOptions, weekRecapDue, MAX_WEEK_STATS,
} from "./week-recap";

// 2026-12-16 ist ein Mittwoch
const WED = "2026-12-16";

describe("Wochen-Video: Wochen", () => {
  it("zeigt standardmäßig die zuletzt abgeschlossene Woche (Mo–So)", () => {
    expect(defaultWeek(WED)).toBe("2026-12-07");
    expect(defaultWeek("2026-12-14")).toBe("2026-12-07"); // Montag
    expect(defaultWeek("2026-12-20")).toBe("2026-12-07"); // Sonntag gehört noch zur laufenden Woche
  });

  it("bietet laufende Woche und vier abgeschlossene Wochen an, andere Werte fallen zurück", () => {
    expect(weekOptions(WED)).toEqual(["2026-12-14", "2026-12-07", "2026-11-30", "2026-11-23", "2026-11-16"]);
    expect(pickWeek("2026-11-30", WED)).toBe("2026-11-30");
    expect(pickWeek("2026-12-15", WED)).toBe("2026-12-07"); // kein Montag
    expect(pickWeek("2025-01-06", WED)).toBe("2026-12-07"); // zu alt
    expect(pickWeek(["2026-11-30"], WED)).toBe("2026-12-07");
    expect(isRunningWeek("2026-12-14", WED)).toBe(true);
    expect(isRunningWeek("2026-12-07", WED)).toBe(false);
  });

  it("Hinweis auf der Startseite nur montags bis mittwochs", () => {
    expect(isTeaserDay("2026-12-14")).toBe(true);
    expect(isTeaserDay(WED)).toBe(true);
    expect(isTeaserDay("2026-12-17")).toBe(false);
    expect(isTeaserDay("2026-12-20")).toBe(false);
  });

  it("Benachrichtigung ab Montag 9 Uhr bis Mittwoch, immer für die Vorwoche", () => {
    expect(weekRecapDue("2026-12-14", 8)).toBeNull();
    expect(weekRecapDue("2026-12-14", 9)).toBe("2026-12-07");
    expect(weekRecapDue(WED, 22)).toBe("2026-12-07");
    expect(weekRecapDue("2026-12-17", 12)).toBeNull();
    expect(weekRecapDue("2026-12-13", 12)).toBeNull();
  });
});

describe("Wochen-Video: Kennzahlen und Auswahl", () => {
  it("verwirft leere Werte, Serie erst ab zwei Wochen, Gewicht darf negativ sein", () => {
    const v = cleanValues({ workouts: 3, minutes: 0, records: Number.NaN, streak: 1, weight: -0.8, habits: -2 });
    expect(v.workouts).toBe(3);
    expect(v.minutes).toBeNull();
    expect(v.records).toBeNull();
    expect(v.streak).toBeNull();
    expect(v.weight).toBe(-0.8);
    expect(v.habits).toBeNull();
    expect(cleanValues({ weight: 0 }).weight).toBeNull();
  });

  it("wählt das Gewicht nie vor und höchstens fünf Werte; Strecke ersetzt die Anzahl Aktivitäten", () => {
    const v = cleanValues({ workouts: 4, minutes: 210, volume_kg: 8200, records: 2, activities: 2, activity_km: 12.5, habits: 9, weight: -0.8 });
    const sel = defaultSelection(v);
    expect(sel).not.toContain("weight");
    expect(sel).not.toContain("activities");
    expect(sel).toEqual(["workouts", "minutes", "volume_kg", "records", "activity_km"]);
    expect(sel.length).toBeLessThanOrEqual(MAX_WEEK_STATS);
    expect(defaultSelection(cleanValues({ activities: 2 }))).toEqual(["activities"]);
  });

  it("übernimmt aus der Auswahl nur verfügbare, bekannte Werte in fester Reihenfolge", () => {
    const v = cleanValues({ workouts: 4, weight: -0.5, habits: 3 });
    expect(parseSelection("weight,workouts,foo,minutes", v)).toEqual(["workouts", "weight"]);
    expect(parseSelection(undefined, v)).toEqual([]);
  });

  it("vergleicht nur zählbare Werte mit der Vorwoche", () => {
    expect(trendOf("workouts", 4, 3)).toEqual({ trend: "up", diff: 1 });
    expect(trendOf("minutes", 100, 150)).toEqual({ trend: "down", diff: -50 });
    expect(trendOf("habits", 5, 5)).toEqual({ trend: "same", diff: 0 });
    expect(trendOf("workouts", 4, 0).trend).toBeNull();
    expect(trendOf("weight", -0.5, -0.2).trend).toBeNull();
    expect(trendOf("records", 2, 1).trend).toBeNull();
  });

  it("zeigt bewegtes Gewicht ab einer Tonne in t, imperial in lb", () => {
    expect(volumeDisplay(850, "metric")).toEqual({ value: 850, unit: "kg", digits: 0 });
    expect(volumeDisplay(8240, "metric")).toEqual({ value: 8.2, unit: "t", digits: 1 });
    expect(volumeDisplay(1000, "imperial")).toEqual({ value: 2205, unit: "lb", digits: 0 });
  });
});

describe("Wochen-Video: Ablauf", () => {
  const scenes = scenesFor(["workouts", "records"]);

  it("hat Intro, je Kennzahl eine Szene und einen Abspann", () => {
    expect(scenes.map((s) => s.kind)).toEqual(["intro", "stat", "stat", "outro"]);
    expect(totalSeconds(scenes)).toBeCloseTo(2.4 + 2.6 * 2 + 3.4);
  });

  it("findet die Szene zu einem Zeitpunkt und bleibt am Ende stehen", () => {
    expect(sceneAt(scenes, 0).scene.kind).toBe("intro");
    const s = sceneAt(scenes, 3);
    expect(s.scene).toEqual({ kind: "stat", key: "workouts", index: 0 });
    expect(s.local).toBeCloseTo(0.6);
    expect(sceneAt(scenes, 99).scene.kind).toBe("outro");
    expect(sceneAt(scenes, 99).local).toBeCloseTo(3.4);
  });

  it("zählt Werte hoch und blendet Szenen ein und aus", () => {
    expect(countUp(10, 0, 2.6)).toBe(0);
    expect(countUp(10, 2, 2.6)).toBe(10);
    expect(countUp(-0.8, 5, 2.6, 1)).toBe(-0.8);
    expect(countUp(100, 0.5, 2.6)).toBeGreaterThan(0);
    expect(sceneAlpha(0, 2.6, true, false)).toBe(1);
    expect(sceneAlpha(0, 2.6, false, false)).toBe(0);
    expect(sceneAlpha(2.6, 2.6, false, true)).toBe(1);
    expect(sceneAlpha(2.6, 2.6, false, false)).toBe(0);
  });
});
