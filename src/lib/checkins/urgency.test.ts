import { describe, expect, it } from "vitest";
import { sortByUrgency, urgencyScore } from "./urgency";

const now = Date.parse("2026-12-10T12:00:00Z");
const base = { status: "submitted", due_date: "2026-12-08", submitted_at: "2026-12-10T08:00:00Z", call_requested: false, needs_followup: false };

describe("urgencyScore", () => {
  it("gewichtet Gesprächswunsch, Rücksprache und Wartezeit", () => {
    expect(urgencyScore(base, now, "2026-12-10")).toBe(0);
    expect(urgencyScore({ ...base, submitted_at: "2026-12-07T12:00:00Z" }, now, "2026-12-10")).toBe(15);
    expect(urgencyScore({ ...base, call_requested: true, needs_followup: true }, now, "2026-12-10")).toBe(50);
    expect(urgencyScore({ ...base, submitted_at: "2026-11-01T00:00:00Z" }, now, "2026-12-10")).toBe(35);
  });
  it("überfällige offene Check-ins steigen begrenzt", () => {
    expect(urgencyScore({ ...base, status: "open", submitted_at: null, due_date: "2026-12-08" }, now, "2026-12-10")).toBe(6);
    expect(urgencyScore({ ...base, status: "open", submitted_at: null, due_date: "2026-01-01" }, now, "2026-12-10")).toBe(21);
  });
  it("sortiert nach Punktzahl, dann Fälligkeit", () => {
    const rows = [
      { ...base, id: "a", due_date: "2026-12-09" },
      { ...base, id: "b", due_date: "2026-12-01" },
      { ...base, id: "c", call_requested: true },
    ];
    expect(sortByUrgency(rows, now, "2026-12-10").map((r) => r.id)).toEqual(["c", "b", "a"]);
  });
});
