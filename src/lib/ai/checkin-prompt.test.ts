import { describe, expect, it } from "vitest";
import { buildCheckinContext, checkinOutputSchema, mapOutput, systemPrompt, type CheckinAiInput } from "./checkin-prompt";
import { isProhibitedRequest, pseudonymize, restore } from "./guard";

const base: CheckinAiInput = {
  locale: "de", title: "Wochen-Check-in", dueDate: "2026-12-07", clientNote: "Anna hier, Woche war stressig. Mail: anna@example.com",
  callRequested: true, goals: "5 kg abnehmen",
  questions: [
    { key: "weight", kind: "number", label: "Gewicht", required: true, config: { unit: "kg", step: 0.1 } },
    { key: "energy", kind: "scale", label: "Energie", required: true, config: { min: 1, max: 10 } },
    { key: "photo", kind: "photo", label: "Fortschrittsbild", required: false, config: {} },
    { key: "wins", kind: "long_text", label: "Was lief gut?", required: false, config: {} },
  ],
  answers: { weight: 72.4, energy: 6, photo: ["11111111-2222-3333-4444-555555555555"], wins: "Drei Trainings geschafft" },
  previous: { dueDate: "2026-11-30", answers: { weight: 73.1, energy: 4 } },
  period: { from: "2026-12-01", to: "2026-12-07" },
  report: {
    training: { sessions: 3, perWeek: 3, minutes: 160, sets: 48, avgRpe: 7.5, topExercises: [{ name: "Kniebeuge", sets: 12, maxKg: 80 }], records: [] },
    weight: { first: 73.1, last: 72.4, count: 4 }, habits: [{ title: "8000 Schritte", logged: 5, expected: 7 }],
    nutrition: { daysLogged: 6, avgKcal: 1850.4, avgProteinG: 131.2 }, activities: { count: 0, minutes: 0 },
  },
};

describe("Check-in-Kontext für die KI", () => {
  it("enthält Antworten mit Vergleich und Kennzahlen, aber keine Dateien", () => {
    const ctx = buildCheckinContext(base);
    expect(ctx).toContain("Gewicht: 72.4 kg | 73.1 kg");
    expect(ctx).toContain("Energie: 6 / 10 | 4 / 10");
    expect(ctx).toContain("Ø 1850 kcal");
    expect(ctx).toContain("8000 Schritte 5/7");
    expect(ctx).not.toContain("Fortschrittsbild");
    expect(ctx).not.toContain("11111111-2222");
  });

  it("Namen und E-Mail werden pseudonymisiert und lokal wiederhergestellt", () => {
    const p = pseudonymize(buildCheckinContext(base), ["Anna", "Anna Muster"]);
    expect(p.text).not.toContain("Anna");
    expect(p.text).not.toContain("anna@example.com");
    const out = mapOutput({ summary: "[PERSON_2] hatte eine stressige Woche.", highlights: [], reply_draft: "Hallo [PERSON_2]!", plan_suggestions: [], medical_flag: false },
      (s) => restore(s, p.map));
    expect(out.reply_draft).toBe("Hallo Anna!");
  });

  it("Anrede: Vorname geht nur als Platzhalter raus und wird lokal wieder eingesetzt", () => {
    const p = pseudonymize(buildCheckinContext({ ...base, addressName: "Anna" }), ["Anna", "Anna Muster"]);
    const line = p.text.split("\n").find((l) => l.startsWith("Anrede der Person:"));
    expect(line).toMatch(/^Anrede der Person: \[PERSON_\d+\]$/);
    const key = line!.split(": ")[1];
    expect(restore(`Hi ${key}, stark!`, p.map, "Anna")).toBe("Hi Anna, stark!");
  });

  it("vom Modell erfundene Platzhalter werden nie angezeigt", () => {
    expect(restore("Hi [PERSON_7], stark!", {}, "Lena")).toBe("Hi Lena, stark!");
    expect(restore("Hi [PERSON_7], stark!", {})).toBe("Hi, stark!");
    expect(restore("Schreib an [EMAIL_3] oder [KONTAKT].", {})).toBe("Schreib an oder.");
  });

  it("medizinische Themen werden erkannt (nicht übertragen)", () => {
    expect(isProhibitedRequest(buildCheckinContext({ ...base, clientNote: "Arzt hat mir ein Medikament verschrieben" }))).toBe(true);
    expect(isProhibitedRequest(buildCheckinContext(base))).toBe(false);
  });

  it("lange Freitexte werden gekürzt", () => {
    const ctx = buildCheckinContext({ ...base, clientNote: "x".repeat(5000) });
    expect(ctx.length).toBeLessThan(3500);
  });

  it("Systemanweisung folgt der Sprache", () => {
    expect(systemPrompt("en")).toContain("English");
    expect(systemPrompt("tr")).toContain("Türkçe");
  });

  it("Ausgabeschema lehnt unbekannte Bereiche ab", () => {
    expect(checkinOutputSchema.safeParse({ summary: "s", highlights: [], reply_draft: "r", plan_suggestions: [{ area: "doping", suggestion: "x", reason: "y" }], medical_flag: false }).success).toBe(false);
  });
});
