import { describe, expect, it } from "vitest";
import { buildTodayList, isBirthday, todayMinutes } from "./today-list";

describe("Heute-Liste", () => {
  it("sortiert nach Dringlichkeit und summiert Zeit", () => {
    const r = buildTodayList([
      { kind: "birthday", clientId: "a", name: "Anna", href: "/x" },
      { kind: "question", clientId: "b", name: "Ben", href: "/x", count: 2 },
      { kind: "churn", clientId: "c", name: "Cem", href: "/x" },
    ]);
    expect(r.items.map((i) => i.kind)).toEqual(["churn", "question", "birthday"]);
    expect(r.totalMinutes).toBe(4 + 6 + 1);
    expect(todayMinutes({ kind: "question", clientId: "b", name: "B", href: "/", count: 0 })).toBe(3);
  });
  it("kürzt und zählt den Rest", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ kind: "memory" as const, clientId: String(i), name: `K${i}`, href: "/" }));
    const r = buildTodayList(many, 12);
    expect(r.items).toHaveLength(12);
    expect(r.more).toBe(3);
    expect(r.totalMinutes).toBe(30);
  });
  it("Geburtstag inkl. 29. Februar", () => {
    expect(isBirthday("1990-12-18", "2026-12-18")).toBe(true);
    expect(isBirthday("1990-12-19", "2026-12-18")).toBe(false);
    expect(isBirthday("2000-02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("2000-02-29", "2028-02-28")).toBe(false);
  });
});
