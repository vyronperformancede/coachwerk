import { describe, expect, it } from "vitest";
import { isProhibitedRequest, pseudonymize, restore } from "./guard";

describe("KI-Schutzregeln", () => {
  it("lehnt medizinische und Substanz-/Dosierungsanfragen ab", () => {
    for (const q of ["Welche Dosierung Testosteron?", "Erstelle ein Peptidprotokoll", "Stelle eine Diagnose", "Which medication helps?", "500 mg/Woche"]) {
      expect(isProhibitedRequest(q)).toBe(true);
    }
    for (const q of ["Erstelle einen Trainingsplan mit 3 Einheiten", "Alternative zu Kniebeugen", "Fasse die Trainingsentwicklung zusammen"]) {
      expect(isProhibitedRequest(q)).toBe(false);
    }
  });

  it("pseudonymisiert Namen und Kontaktdaten und stellt sie lokal wieder her", () => {
    const input = "Anna Beispiel (anna@example.invalid, +49 170 1234567) hat diese Woche 3x trainiert. Anna ist motiviert.";
    const { text, map } = pseudonymize(input, ["Anna Beispiel", "Anna"]);
    expect(text).not.toMatch(/Anna|example|1234567/);
    expect(text).toContain("[PERSON_");
    expect(restore(text, map)).toBe(input);
  });
});
