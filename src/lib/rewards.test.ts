import { describe, expect, it } from "vitest";
import { rewardProgress, sessionMinutes } from "./rewards";

const data = {
  sessions: [{ day: "2026-12-01", minutes: 50 }, { day: "2026-12-10", minutes: 60 }, { day: "2026-12-12", minutes: 45 }],
  activities: [
    { day: "2026-12-11", type: "running", minutes: 30, km: 5.2 },
    { day: "2026-12-13", type: "cycling", minutes: 40, km: 15 },
    { day: "2026-12-14", type: "treadmill", minutes: 20, km: 3.3 },
  ],
  checkins: ["2026-11-30", "2026-12-07", "2026-12-14"],
};

describe("rewardProgress", () => {
  it("zählt nur ab dem Starttag", () => {
    expect(rewardProgress("workouts", "2026-12-10", data)).toBe(2);
    expect(rewardProgress("checkins", "2026-12-01", data)).toBe(2);
  });
  it("addiert Trainings- und Cardio-Minuten", () => {
    expect(rewardProgress("training_minutes", "2026-12-10", data)).toBe(60 + 45 + 30 + 40 + 20);
  });
  it("zählt nur Laufen und Laufband als Lauf-Kilometer", () => {
    expect(rewardProgress("run_km", "2026-12-01", data)).toBe(8.5);
  });
});

describe("sessionMinutes", () => {
  it("zieht Pausen ab und begrenzt", () => {
    expect(sessionMinutes("2026-12-10T10:00:00Z", "2026-12-10T11:00:00Z", 600)).toBe(50);
    expect(sessionMinutes("2026-12-10T10:00:00Z", null, 0)).toBe(0);
    expect(sessionMinutes("2026-12-10T10:00:00Z", "2026-12-11T10:00:00Z", 0)).toBe(300);
  });
});
