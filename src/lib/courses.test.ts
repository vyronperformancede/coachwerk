import { describe, expect, it } from "vitest";
import { parseQuiz, percent, quizToText } from "./courses";

describe("parseQuiz", () => {
  it("liest Fragen, Antworten und Lösungen", () => {
    const r = parseQuiz("Was ist 2+2?\n- 3\n* 4\n\nWelche sind Farben?\n* Rot\n* Blau\n- Tisch");
    expect(r).toEqual({ ok: true, quiz: [{ question: "Was ist 2+2?", options: ["3", "4"] }, { question: "Welche sind Farben?", options: ["Rot", "Blau", "Tisch"] }], answers: [[1], [0, 1]] });
  });
  it("lehnt ungültige Formate ab", () => {
    expect(parseQuiz("")).toEqual({ ok: false, error: "empty" });
    expect(parseQuiz("Frage\n- nur eine")).toEqual({ ok: false, error: "format" });
    expect(parseQuiz("Frage\n- a\n- b")).toEqual({ ok: false, error: "noCorrect" });
    expect(parseQuiz("Frage\na\n* b")).toEqual({ ok: false, error: "format" });
  });
  it("Rundreise über Text", () => {
    const text = "Q1\n- a\n* b\n\nQ2\n* x\n- y";
    const r = parseQuiz(text);
    expect(r.ok && quizToText(r.quiz, r.answers)).toBe(text);
  });
  it("percent", () => { expect(percent(1, 3)).toBe(33); expect(percent(0, 0)).toBe(0); });
});
