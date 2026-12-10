import { describe, expect, it } from "vitest";
import { fromTemplate, position, progress, span, toTemplate, type RoadmapEntry } from "./index";

const e = (p: Partial<RoadmapEntry>): RoadmapEntry => ({ id: "x", kind: "phase", title: "t", start: "2026-01-01", end: null, status: "planned", source: "roadmap", ...p });

describe("Roadmap", () => {
  it("Gesamtzeitraum und Fortschritt", () => {
    const items = [e({ start: "2026-01-01", end: "2026-03-31" }), e({ kind: "milestone", start: "2026-02-01", status: "done" }), e({ kind: "goal", start: "2026-03-31" }), e({ kind: "milestone", start: "2026-03-01", status: "skipped" })];
    expect(span(items)).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    const p = progress(items, "2026-02-15");
    expect(p.milestonesDone).toBe(1);
    expect(p.milestonesTotal).toBe(2);
    expect(p.time).toBeCloseTo(45 / 89, 3);
    expect(progress(items, "2027-01-01").time).toBe(1);
  });
  it("Position auf der Zeitachse", () => {
    expect(position({ start: "2026-01-01", end: "2026-01-10" }, { from: "2026-01-01", to: "2026-01-20" })).toEqual({ left: 0, width: 50 });
    expect(position({ start: "2026-01-11", end: null }, { from: "2026-01-01", to: "2026-01-20" }).left).toBe(50);
  });
  it("Vorlage hin und zurück", () => {
    const tpl = toTemplate([
      { kind: "phase", title: "Aufbau", description: null, start_date: "2026-01-05", end_date: "2026-02-01" },
      { kind: "milestone", title: "Test", description: "x", start_date: "2026-02-02", end_date: null },
      { kind: "content", title: "Video", description: null, start_date: "2026-01-10", end_date: null },
    ]);
    expect(tpl).toEqual([
      { kind: "phase", title: "Aufbau", description: null, offset_days: 0, duration_days: 27 },
      { kind: "milestone", title: "Test", description: "x", offset_days: 28, duration_days: null },
    ]);
    expect(fromTemplate(tpl, "2026-06-01")[1]).toMatchObject({ start_date: "2026-06-29", end_date: null });
  });
});
