import { describe, expect, it } from "vitest";
import { CHANGELOG } from "./changelog";

describe("öffentliche Neuerungen", () => {
  it("haben in allen Sprachen dieselben Einträge in derselben Reihenfolge", () => {
    const shape = (l: keyof typeof CHANGELOG) => CHANGELOG[l].map((r) => `${r.date}:${r.items.length}`);
    expect(shape("en")).toEqual(shape("de"));
    expect(shape("tr")).toEqual(shape("de"));
  });
  it("sind neueste zuerst sortiert und frei von internen Begriffen", () => {
    for (const list of Object.values(CHANGELOG)) {
      const dates = list.map((r) => r.date);
      expect([...dates].sort().reverse()).toEqual(dates);
      for (const r of list) for (const i of [r.title, ...r.items]) expect(i).not.toMatch(/Super-Admin|\/app\/|\/admin|RLS|Migration|`/);
    }
  });
});
