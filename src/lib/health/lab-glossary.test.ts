import { describe, expect, it } from "vitest";
import { de } from "@/i18n/messages/de";
import { LAB_GLOSSARY, labGlossaryKey } from "./lab-glossary";

describe("labGlossaryKey", () => {
  it.each([
    ["Ferritin", "ferritin"], ["Hämoglobin", "hemoglobin"], ["Haemoglobin", "hemoglobin"], ["HbA1c", "hba1c"], ["Hb", "hemoglobin"],
    ["Vitamin D (25-OH)", "vitd"], ["25-OH-Vitamin D3", "vitd"], ["TSH basal", "tsh"], ["fT4", "ft4"], ["LDL-Cholesterin", "ldl"],
    ["HDL", "hdl"], ["Cholesterin gesamt", "cholesterol"], ["Gesamt-Cholesterin", "cholesterol"], ["CRP", "crp"], ["hs-CRP", "crp"],
    ["Transferrinsättigung", "tsat"], ["Transferrin", "transferrin"], ["Gamma-GT", "ggt"], ["GOT (AST)", "ast"], ["GPT", "alt"],
    ["CK", "ck"], ["Kreatinin", "creatinine"], ["eGFR", "egfr"], ["Testosteron gesamt", "testosterone"], ["Östradiol", "estradiol"],
    ["Vitamin B12", "b12"], ["Holo-TC", "b12"], ["Magnesium", "magnesium"], ["Kalium", "potassium"], ["Lp(a)", "lpa"],
  ])("%s → %s", (marker, key) => expect(labGlossaryKey(marker)).toBe(key));

  it("unbekannte Werte ohne Fragezeichen", () => {
    expect(labGlossaryKey("Eisenbindungskapazität")).toBeNull();
    expect(labGlossaryKey("Xyz")).toBeNull();
    expect(labGlossaryKey(" ")).toBeNull();
  });

  it("jeder Eintrag hat einen Text", () => {
    const g = (de as unknown as { health: { glossary: Record<string, string> } }).health.glossary;
    for (const [key] of LAB_GLOSSARY) expect(g[key], key).toBeTruthy();
  });
});
