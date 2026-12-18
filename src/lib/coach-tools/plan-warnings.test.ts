import { describe, expect, it } from "vitest";
import { planWarnings } from "./plan-warnings";

const ex = [
  { id: "1", name: "Kniebeuge", primary: "quadriceps", secondary: ["glutes"], equipment: "barbell" },
  { id: "2", name: "Liegestütz", primary: "chest", secondary: ["triceps"], equipment: "bodyweight" },
  { id: "1", name: "Kniebeuge", primary: "quadriceps", secondary: ["glutes"], equipment: "barbell" },
];

describe("Plan-Warnungen", () => {
  it("meldet Beschwerden einmal pro Übung", () => {
    const r = planWarnings(ex, ["knee", "shoulder"], []);
    expect(r.limit).toEqual([{ id: "1", name: "Kniebeuge", areas: ["knee"] }, { id: "2", name: "Liegestütz", areas: ["shoulder"] }]);
    expect(r.equipment).toEqual([]);
  });
  it("meldet Studio-Geräte nur ohne Studio", () => {
    expect(planWarnings(ex, [], ["home"]).equipment).toEqual([{ id: "1", name: "Kniebeuge", equipment: "barbell" }]);
    expect(planWarnings(ex, [], ["home", "gym"]).equipment).toEqual([]);
    expect(planWarnings(ex, [], []).count).toBe(0);
  });
});
