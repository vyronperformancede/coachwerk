import { describe, expect, it } from "vitest";
import { capacity, findTwins, kgPer4Weeks, similarity, templateEffects } from "./coach-insights";

describe("Kapazitäts-Planer", () => {
  it("rechnet Auslastung und freie Plätze", () => {
    const c = capacity({ activeClients: 20, checkinsPerWeek: 20, messagesPerWeek: 100, minutesPerCheckin: 12, minutesPerMessage: 2, minutesPerClient: 6, hoursAvailable: 15 });
    expect(c.hoursUsed).toBe(9.3); // 240 + 200 + 120 = 560 min
    expect(c.loadPct).toBe(62);
    expect(c.perClientMin).toBe(28);
    expect(c.freeClients).toBe(8); // (810 − 560) / 28
    expect(c.level).toBe("ok");
  });
  it("warnt bei Überlastung", () => {
    expect(capacity({ activeClients: 40, checkinsPerWeek: 40, messagesPerWeek: 300, minutesPerCheckin: 15, minutesPerMessage: 2, minutesPerClient: 5, hoursAvailable: 15 }).level).toBe("over");
  });
});

describe("Plan-Wirksamkeit", () => {
  it("mittelt je Vorlage", () => {
    const e = templateEffects([
      { templateId: "a", kgPer4w: -1, checkinRate: 1, workoutsPerWeek: 3 },
      { templateId: "a", kgPer4w: -2, checkinRate: 0.5, workoutsPerWeek: 2 },
      { templateId: "b", kgPer4w: null, checkinRate: null, workoutsPerWeek: 1 },
    ]);
    expect(e[0]).toEqual({ templateId: "a", clients: 2, kgPer4w: -1.5, checkinRate: 0.75, workoutsPerWeek: 2.5 });
    expect(e[1].kgPer4w).toBeNull();
  });
  it("Steigung je 4 Wochen", () => {
    expect(kgPer4Weeks([{ date: "2026-11-01", kg: 80 }, { date: "2026-11-29", kg: 78 }])).toBe(-2);
    expect(kgPer4Weeks([{ date: "2026-11-01", kg: 80 }, { date: "2026-11-05", kg: 79 }])).toBeNull();
  });
});

describe("Klienten-Zwillinge", () => {
  const me = { id: "me", goal: "Abnehmen und fitter werden", experience: "beginner", age: 34, startKg: 82 };
  it("ähnliche Profile zuerst", () => {
    const twins = findTwins(me, [
      { id: "a", goal: "abnehmen", experience: "beginner", age: 36, startKg: 85 },
      { id: "b", goal: "Muskelaufbau", experience: "advanced", age: 22, startKg: 60 },
      me,
    ]);
    expect(twins.map((t) => t.id)).toEqual(["a"]);
    expect(twins[0].score).toBeGreaterThan(85);
  });
  it("zu wenig Merkmale: kein Treffer", () => {
    expect(similarity({ id: "x", goal: null, experience: "beginner", age: null, startKg: null }, { id: "y", goal: null, experience: "beginner", age: null, startKg: null })).toBe(0);
  });
});
