import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/recovery/score";
import { sleepCoach } from "./sleep-coach";

const today = "2026-12-19";
const logs = (mins: (number | null)[]) => mins.map((m, i) => ({ log_date: addDays(today, -i), sleep_minutes: m, resting_hr: null, hrv_ms: null }));

describe("sleepCoach", () => {
  it("ohne genug Nächte: Hinweis auf fehlende Daten", () => {
    expect(sleepCoach(logs([420, null]), today).tips).toEqual(["noData"]);
  });
  it("gute Woche", () => {
    const r = sleepCoach(logs([460, 470, 455, 480, 465, 450, 470]), today);
    expect(r.tips).toEqual(["good"]);
    expect(r.debt).toBe(0);
    expect(r.avg7).toBe(464);
  });
  it("Schlafschuld, kurze und unregelmäßige Nächte", () => {
    const r = sleepCoach(logs([300, 480, 330, 500, 320, 470, 400]), today);
    expect(r.debt).toBe(150 + 120 + 130 + 50);
    expect(r.shortNights).toBe(3);
    expect(r.tips).toEqual(["debt", "short", "irregular"]);
  });
  it("Verbesserung gegenüber der Vorwoche", () => {
    const r = sleepCoach(logs([440, 445, 450, 440, 445, 450, 440, 400, 405, 400, 410, 400, 405, 400]), today);
    expect(r.tips).toContain("improving");
  });
});
