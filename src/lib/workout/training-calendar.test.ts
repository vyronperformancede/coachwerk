import { describe, expect, it } from "vitest";
import { trainingOccurrences } from "./training-calendar";

const base = { clientId: "c1", weekdays: [0, 3], time: "18:30", minutes: 60, timezone: "Europe/Berlin", updatedAt: "2026-12-01T10:00:00Z", program: "Kraft" };

describe("Trainingszeiten im Kalender-Abo", () => {
  it("legt je Wochentag einen Termin in der Zeitzone an", () => {
    const list = trainingOccurrences(base, new Date("2026-12-14T08:00:00Z"), "Training", 2); // Montag
    expect(list.map((e) => e.uid)).toEqual(["training-c1-2026-12-14", "training-c1-2026-12-17", "training-c1-2026-12-21", "training-c1-2026-12-24"]);
    expect(list[0].start.toISOString()).toBe("2026-12-14T17:30:00.000Z");
    expect(list[0].end.toISOString()).toBe("2026-12-14T18:30:00.000Z");
    expect(list[0].summary).toBe("Training · Kraft");
  });
  it("ohne Programm nur das Label, kaputte Uhrzeit ergibt nichts", () => {
    expect(trainingOccurrences({ ...base, program: null }, new Date("2026-12-14T08:00:00Z"), "Training", 1)[0].summary).toBe("Training");
    expect(trainingOccurrences({ ...base, time: "7" }, new Date(), "Training")).toEqual([]);
  });
});
