import { describe, expect, it } from "vitest";
import { presetQuestions, surveyQuestionsSchema, surveyStats, validateAnswers } from "./index";

const qs = presetQuestions("exit", (k) => k, ["Preis", "Zeit"]);

describe("Befragungen", () => {
  it("Vorlagen sind gültig", () => {
    for (const k of ["satisfaction", "feedback", "exit"] as const) expect(surveyQuestionsSchema.safeParse(presetQuestions(k, (x) => x, ["a", "b"])).success).toBe(true);
  });
  it("validiert Antworten gegen den Snapshot", () => {
    expect(validateAnswers(qs, { reason: "Preis", rating: "4", extra: "x" })).toEqual({ ok: true, answers: { reason: "Preis", rating: 4 } });
    expect(validateAnswers(qs, { reason: "Unbekannt" })).toEqual({ ok: false, missing: ["reason"] });
    expect(validateAnswers(qs, { rating: "9" })).toEqual({ ok: false, missing: ["rating"] });
    const sat = presetQuestions("satisfaction", (k) => k, []);
    expect(validateAnswers(sat, {})).toEqual({ ok: false, missing: ["rating"] });
  });
  it("berechnet Ø Bewertung, NPS und Quote", () => {
    const s = surveyStats([
      { answers: { rating: 5, nps: 10 }, responded_at: "x", declined_at: null },
      { answers: { rating: 3, nps: 5 }, responded_at: "x", declined_at: null },
      { answers: null, responded_at: null, declined_at: "x" },
      { answers: null, responded_at: null, declined_at: null },
    ]);
    expect(s).toMatchObject({ sent: 4, answered: 2, declined: 1, responseRate: 0.5, avgRating: 4, nps: 0 });
  });
});
