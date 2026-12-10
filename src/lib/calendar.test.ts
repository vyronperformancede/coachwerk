import { describe, expect, it } from "vitest";
import { buildIcs, expandSeries, icsEscape, mondayOf, tzOffsetMinutes, utcToZonedInput, zonedToUtc } from "./calendar";

describe("Zeitzonen", () => {
  it("rechnet Berliner Wandzeit inkl. Sommerzeit in UTC um", () => {
    expect(zonedToUtc("2026-01-15T10:00", "Europe/Berlin")?.toISOString()).toBe("2026-01-15T09:00:00.000Z");
    expect(zonedToUtc("2026-07-15T10:00", "Europe/Berlin")?.toISOString()).toBe("2026-07-15T08:00:00.000Z");
    expect(zonedToUtc("2026-07-15T10:00", "UTC")?.toISOString()).toBe("2026-07-15T10:00:00.000Z");
    expect(zonedToUtc("kaputt", "UTC")).toBeNull();
  });
  it("Hin- und Rückweg sind konsistent", () => {
    const d = new Date("2026-03-29T08:30:00Z");
    expect(utcToZonedInput(d, "Europe/Berlin")).toBe("2026-03-29T10:30");
    expect(tzOffsetMinutes(new Date("2026-01-01T00:00:00Z"), "Europe/Berlin")).toBe(60);
  });
  it("Wochenbeginn ist Montag", () => {
    expect(mondayOf("2026-12-10")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
  });
});

describe("Serien", () => {
  it("behält die lokale Uhrzeit über die Zeitumstellung", () => {
    const s = expandSeries("2026-03-23T18:00", "Europe/Berlin", "weekly", 2);
    expect(s.map((d) => d.toISOString())).toEqual(["2026-03-23T17:00:00.000Z", "2026-03-30T16:00:00.000Z"]);
  });
  it("14-tägig und Obergrenze", () => {
    expect(expandSeries("2026-01-05T09:00", "UTC", "biweekly", 3).map((d) => d.toISOString().slice(0, 10))).toEqual(["2026-01-05", "2026-01-19", "2026-02-02"]);
    expect(expandSeries("2026-01-05T09:00", "UTC", "weekly", 500)).toHaveLength(52);
    expect(expandSeries("2026-01-05T09:00", "UTC", "none", 10)).toHaveLength(1);
  });
});

describe("ICS", () => {
  it("maskiert Sonderzeichen und erzeugt gültige Struktur", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\;c\\\\d\\ne");
    const ics = buildIcs([{ uid: "1@x", start: new Date("2026-01-05T09:00:00Z"), end: new Date("2026-01-05T10:00:00Z"), summary: "Call, kurz", cancelled: true, updated: new Date("2026-01-01T00:00:00Z") }], "Test");
    expect(ics).toContain("DTSTART:20260105T090000Z");
    expect(ics).toContain("SUMMARY:Call\\, kurz");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("faltet lange Zeilen", () => {
    const ics = buildIcs([{ uid: "1", start: new Date(0), end: new Date(3600_000), summary: "ä".repeat(100) }], "T");
    expect(ics).toContain("\r\n ");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
