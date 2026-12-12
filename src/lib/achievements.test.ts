import { describe, expect, it } from "vitest";
import { buildAchievementView, newBadges, recentBadges, thresholdDisplay, tierTone, type AchievementDef } from "./achievements";

const defs: AchievementDef[] = [
  { key: "workouts:1", metric: "workouts", threshold: 1, tier: 1, sort_order: 101 },
  { key: "workouts:10", metric: "workouts", threshold: 10, tier: 2, sort_order: 102 },
  { key: "workouts:25", metric: "workouts", threshold: 25, tier: 3, sort_order: 103 },
  { key: "volume_kg:10000", metric: "volume_kg", threshold: 10000, tier: 1, sort_order: 401 },
  { key: "unknown:1", metric: "unknown", threshold: 1, tier: 1, sort_order: 1 },
];

describe("Erfolge", () => {
  it("führt Katalog, Freischaltungen und Werte zusammen", () => {
    const view = buildAchievementView(defs, [
      { achievement_key: "workouts:1", unlocked_at: "2026-12-01T10:00:00Z", seen_at: "2026-12-01T10:00:00Z" },
      { achievement_key: "workouts:10", unlocked_at: "2026-12-10T10:00:00Z", seen_at: null },
    ], { workouts: 16 });
    expect(view.map((m) => m.metric)).toEqual(["workouts", "volume_kg"]);
    const w = view[0];
    expect(w.unlocked).toBe(2);
    expect(w.next).toBe(25);
    // (16 − 10) / (25 − 10) = 40 %
    expect(w.progress).toBe(40);
    expect(view[1]).toMatchObject({ value: 0, unlocked: 0, next: 10000, progress: 0 });
  });
  it("alle Stufen erreicht → 100 % ohne nächste Stufe", () => {
    const view = buildAchievementView(defs.slice(0, 3), ["workouts:1", "workouts:10", "workouts:25"].map((k) => ({ achievement_key: k, unlocked_at: "2026-12-01T00:00:00Z", seen_at: null })), { workouts: 30 });
    expect(view[0]).toMatchObject({ next: null, progress: 100, unlocked: 3 });
  });
  it("Fortschritt bleibt zwischen 0 und 100, auch wenn der Wert noch nicht nachgezogen ist", () => {
    const view = buildAchievementView(defs.slice(0, 3), [], { workouts: 99 });
    expect(view[0].progress).toBe(100);
  });
  it("neue und zuletzt freigeschaltete Abzeichen", () => {
    const view = buildAchievementView(defs, [
      { achievement_key: "workouts:1", unlocked_at: "2026-12-01T10:00:00Z", seen_at: null },
      { achievement_key: "workouts:10", unlocked_at: "2026-12-10T10:00:00Z", seen_at: null },
      { achievement_key: "volume_kg:10000", unlocked_at: "2026-12-05T10:00:00Z", seen_at: "2026-12-05T11:00:00Z" },
    ], { workouts: 12, volume_kg: 12000 });
    expect(newBadges(view).map((b) => b.badge.key)).toEqual(["workouts:10", "workouts:1"]);
    expect(recentBadges(view, 2).map((b) => b.badge.key)).toEqual(["workouts:10", "volume_kg:10000"]);
  });
  it("Anzeige der Schwelle und Stufenfarbe", () => {
    expect(thresholdDisplay("volume_kg", 50000)).toEqual({ value: 50, unit: "t" });
    expect(thresholdDisplay("activity_km", 42)).toEqual({ value: 42, unit: "km" });
    expect(thresholdDisplay("workouts", 10)).toEqual({ value: 10, unit: null });
    expect([1, 2, 3, 4, 5, 7].map(tierTone)).toEqual(["bronze", "bronze", "silver", "silver", "gold", "gold"]);
  });
});
