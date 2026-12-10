import { describe, expect, it } from "vitest";
import { addMonthsIso, renderContract, termEnd } from "./contracts";

describe("Verträge", () => {
  it("ersetzt bekannte Platzhalter und lässt unbekannte stehen", () => {
    expect(renderContract("Hallo {kunde}, Paket {paket}, {unbekannt}", { kunde: "Max Muster", paket: "Premium" }))
      .toBe("Hallo Max Muster, Paket Premium, {unbekannt}");
    expect(renderContract("{kunde}{kunde}", { kunde: "A" })).toBe("AA");
    // Platzhalter im eingesetzten Wert werden nicht erneut ersetzt
    expect(renderContract("{kunde}", { kunde: "{paket}", paket: "X" })).toBe("{paket}");
  });

  it("rechnet Monate mit Monatsende-Begrenzung", () => {
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsIso("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("Laufzeitende ist der Tag vor dem Folgetermin", () => {
    expect(termEnd("2026-01-01", 3)).toBe("2026-03-31");
    expect(termEnd("2026-03-15", 1)).toBe("2026-04-14");
    expect(termEnd("2026-03-15", null)).toBeNull();
  });
});
