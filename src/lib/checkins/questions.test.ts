import { describe, expect, it } from "vitest";
import { isOverdue, missingRequired, nextDueDate, numericDelta, questionSchema, rowValue, templateSchema, uniqueKey, type Question } from "./questions";

const q = (o: Partial<Question>): Question => ({ key: "k", kind: "number", label: "L", required: false, config: {}, ...o });

describe("Check-in-Fragen", () => {
  it("validiert Skalen und Auswahlfragen", () => {
    expect(questionSchema.safeParse(q({ kind: "scale", config: { min: 1, max: 10 } })).success).toBe(true);
    expect(questionSchema.safeParse(q({ kind: "scale", config: {} })).success).toBe(false);
    expect(questionSchema.safeParse(q({ config: { min: 5, max: 5 } })).success).toBe(false);
    expect(questionSchema.safeParse(q({ kind: "single_choice", config: { choices: ["a"] } })).success).toBe(false);
    expect(questionSchema.safeParse(q({ kind: "multi_choice", config: { choices: ["a", "a"] } })).success).toBe(false);
    expect(questionSchema.safeParse(q({ kind: "multi_choice", config: { choices: ["a", "b"] } })).success).toBe(true);
    expect(questionSchema.safeParse(q({ key: "Bad Key" })).success).toBe(false);
  });
  it("lehnt doppelte Schlüssel in Vorlagen ab", () => {
    const r = templateSchema.safeParse({ id: null, name: "T", description: "", questions: [q({}), q({})] });
    expect(r.success).toBe(false);
  });
  it("erzeugt eindeutige Schlüssel", () => {
    expect(uniqueKey("weight", new Set())).toBe("weight");
    expect(uniqueKey("weight", new Set(["weight", "weight_2"]))).toBe("weight_3");
    expect(uniqueKey("Mein Feld!", new Set())).toBe("mein_feld_");
  });
  it("findet fehlende Pflichtantworten", () => {
    const qs = [q({ key: "a", required: true }), q({ key: "b", required: true, kind: "multi_choice" }), q({ key: "c" })];
    expect(missingRequired(qs, { a: 0, b: [] })).toEqual(["b"]);
    expect(missingRequired(qs, { a: "", b: ["x"] })).toEqual(["a"]);
  });
  it("liest Antwortzeilen und berechnet Differenzen", () => {
    expect(rowValue({ question_key: "w", value_number: 80.5, value_text: null, value_bool: null, value_choices: null })).toBe(80.5);
    expect(rowValue({ question_key: "w", value_number: null, value_text: null, value_bool: false, value_choices: null })).toBe(false);
    expect(numericDelta(79.9, 80.4)).toBe(-0.5);
    expect(numericDelta("x", 1)).toBeNull();
  });
  it("berechnet den nächsten Fälligkeitstermin und Überfälligkeit", () => {
    expect(nextDueDate("2026-01-05", 7, "2026-01-01")).toBe("2026-01-05");
    expect(nextDueDate("2026-01-05", 7, "2026-01-05")).toBe("2026-01-05");
    expect(nextDueDate("2026-01-05", 7, "2026-01-06")).toBe("2026-01-12");
    expect(nextDueDate("2026-01-05", 14, "2026-01-20")).toBe("2026-02-02");
    expect(isOverdue("open", "2026-01-05", "2026-01-06")).toBe(true);
    expect(isOverdue("submitted", "2026-01-05", "2026-01-06")).toBe(false);
    expect(isOverdue("open", "2026-01-06", "2026-01-06")).toBe(false);
  });
});
