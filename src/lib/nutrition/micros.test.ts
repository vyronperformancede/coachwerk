import { describe, expect, it } from "vitest";
import { cleanMicros, parseMicrosForm, scaleAmount, sumMicros, targetRange } from "./micros";

describe("Mikronährstoffe", () => {
  it("Formular: leer = keine Angabe, Komma, ungültige Werte", () => {
    const f: Record<string, string> = { micro_vit_c_mg: "12,5", micro_iron_mg: "", micro_zinc_mg: "-1" };
    expect(parseMicrosForm((k) => f[k] ?? null)).toEqual({ micros: { vit_c_mg: 12.5 }, invalid: ["zinc_mg"] });
  });
  it("unbekannte Schlüssel werden verworfen", () => {
    expect(cleanMicros({ vit_c_mg: 3, erfunden: 5, iron_mg: "x" })).toEqual({ vit_c_mg: 3 });
  });
  it("Summe mit Fehlstellen statt Schätzung", () => {
    const t = sumMicros([{ micros: { vit_c_mg: 50 }, grams: 200 }, { micros: {}, grams: 100 }]);
    expect(t.values.vit_c_mg).toBe(100);
    expect(t.missing.vit_c_mg).toBe(1);
    expect(t.missing.iron_mg).toBe(2);
    expect(t.values.iron_mg).toBeUndefined();
  });
  it("Zielbereich und Skalierung", () => {
    expect(targetRange(2000, 5)).toEqual([1900, 2100]);
    expect(targetRange(2000, null)).toEqual([2000, 2000]);
    expect(targetRange(null, 5)).toBeNull();
    expect(scaleAmount(150, 4, 2)).toBe(75);
    expect(scaleAmount(33, 3, 1)).toBe(11);
  });
});
