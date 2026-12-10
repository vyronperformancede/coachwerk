import { describe, expect, it } from "vitest";
import { ALL_WIDGETS, resolveWidgets } from "./dashboard-widgets";

describe("resolveWidgets", () => {
  it("Standard: alle Widgets", () => expect(resolveWidgets(null)).toEqual([...ALL_WIDGETS]));
  it("behält Reihenfolge, entfernt Unbekanntes und Doppeltes", () => {
    expect(resolveWidgets(["unread", "x", "active", "unread"])).toEqual(["unread", "active"]);
    expect(resolveWidgets([])).toEqual([]);
  });
});
