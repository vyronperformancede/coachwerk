import { describe, expect, it } from "vitest";
import { formatLabRange, labOutputSchema, maskBirthDates, normalizeLabOutput, parseLabRange, parseLabValue, pdfTextUsable } from "./lab-prompt";

const row = (r: Partial<Record<string, unknown>>) => ({ marker: "Ferritin", value: 42, value_text: null, unit: "ng/ml", ref_low: 30, ref_high: 400, ref_text: null, ...r });
const out = (results: unknown[], extra: Record<string, unknown> = {}) =>
  labOutputSchema.parse({ is_lab_report: true, measured_on: "2026-12-01", lab_name: "Labor Nord", results, ...extra });

describe("normalizeLabOutput", () => {
  it("übernimmt nur gültige Zeilen und ordnet den Referenzbereich", () => {
    const d = normalizeLabOutput(out([row({}), row({ marker: "TSH", value: 2.1, ref_low: 4.0, ref_high: 0.4, unit: "mU/l" }), row({ marker: "  ", value: 1 }), row({ marker: "CRP", value: null, value_text: "<0,5" }), row({ marker: "Leer", value: null })]), "2026-12-12");
    expect(d.isLabReport).toBe(true);
    expect(d.rows.map((r) => r.marker)).toEqual(["Ferritin", "TSH", "CRP"]);
    expect(d.rows[1]).toMatchObject({ ref_low: 0.4, ref_high: 4.0 });
    expect(d.rows[2]).toMatchObject({ value: null, value_text: "<0,5" });
  });
  it("verwirft Zukunfts- und ungültige Daten, Platzhalter und Dubletten", () => {
    const d = normalizeLabOutput(out([row({}), row({ value: 50 }), row({ marker: "[PERSON_1]" })], { measured_on: "2027-01-01", lab_name: "[PERSON_1]" }), "2026-12-12");
    expect(d.measuredOn).toBeNull();
    expect(d.labName).toBeNull();
    expect(d.rows).toHaveLength(1);
    expect(normalizeLabOutput(out([row({})], { measured_on: "12.01.2026" }), "2026-12-12").measuredOn).toBeNull();
  });
  it("kein Laborbefund ohne Werte", () => {
    expect(normalizeLabOutput(out([]), "2026-12-12").isLabReport).toBe(false);
    expect(normalizeLabOutput(out([row({})], { is_lab_report: false }), "2026-12-12").isLabReport).toBe(false);
  });
});

describe("Eingabe im Prüfschritt", () => {
  it("Wert: Zahl mit Komma oder Text", () => {
    expect(parseLabValue("4,2")).toEqual({ value: 4.2, value_text: null });
    expect(parseLabValue("<0,5")).toEqual({ value: null, value_text: "<0,5" });
    expect(parseLabValue(" ")).toEqual({ value: null, value_text: null });
  });
  it("Referenzbereich: von–bis oder Text, Rundreise", () => {
    expect(parseLabRange("3,5 – 5,0")).toEqual({ ref_low: 3.5, ref_high: 5, ref_text: null });
    expect(parseLabRange("0.4-4")).toEqual({ ref_low: 0.4, ref_high: 4, ref_text: null });
    expect(parseLabRange("< 5")).toEqual({ ref_low: null, ref_high: null, ref_text: "< 5" });
    expect(parseLabRange("9 - 3").ref_text).toBe("9 - 3");
    expect(parseLabRange(formatLabRange({ ref_low: 3.5, ref_high: 5, ref_text: null }, "de"))).toEqual({ ref_low: 3.5, ref_high: 5, ref_text: null });
  });
});

describe("Datenschutz", () => {
  it("ersetzt Geburtsdaten, lässt Befunddaten stehen", () => {
    const t = maskBirthDates("Patient: X, geb. 01.02.1990\nGeburtsdatum: 1990-02-01\nEntnahme: 03.12.2026");
    expect(t).not.toContain("01.02.1990");
    expect(t).not.toContain("1990-02-01");
    expect(t).toContain("03.12.2026");
  });
  it("erkennt Scans ohne Textebene", () => {
    expect(pdfTextUsable("  ")).toBe(false);
    expect(pdfTextUsable("Ferritin 42 ng/ml 30 - 400 ".repeat(4))).toBe(true);
  });
});
