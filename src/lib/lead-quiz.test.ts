import { describe, expect, it } from "vitest";
import { buildQuizPreview, isQuizAnswers, quizAnswersFromLead, quizScoreOfLead, scoreQuizLead, type QuizAnswers } from "./lead-quiz";

const base: QuizAnswers = { goal: "fat_loss", level: "beginner", days: "3", place: "home", obstacle: "motivation", start: "now" };

describe("Lead-Quiz", () => {
  it("prüft Antworten streng gegen die festen Optionen", () => {
    expect(isQuizAnswers(base)).toBe(true);
    expect(isQuizAnswers({ ...base, days: "7" })).toBe(false);
    expect(isQuizAnswers({ ...base, goal: undefined })).toBe(false);
    expect(isQuizAnswers(null)).toBe(false);
  });

  it("baut eine passende Beispielwoche je nach Trainingstagen und Ziel", () => {
    const p = buildQuizPreview(base);
    expect(p.split).toBe("full3");
    expect(p.week.filter((s) => s === "full")).toHaveLength(3);
    expect(p.week.filter((s) => s === "cardio")).toHaveLength(2); // Fettabbau: 2 lockere Ausdauereinheiten
    expect(p.week[6]).toBe("rest"); // Sonntag bleibt frei
    expect(p.steps).toBe(10000);
    expect(buildQuizPreview({ ...base, days: "4" }).split).toBe("upperLower");
    expect(buildQuizPreview({ ...base, days: "5", level: "advanced" }).split).toBe("ppl");
    expect(buildQuizPreview({ ...base, days: "5" }).split).toBe("upperLowerFull");
    expect(buildQuizPreview({ ...base, obstacle: "time" }).minutes).toBe("short");
    for (const days of ["2", "3", "4", "5"] as const) {
      const w = buildQuizPreview({ ...base, days, goal: "performance" }).week;
      expect(w).toHaveLength(7);
      expect(w.filter((s) => !["rest", "cardio", "intervals", "mobility"].includes(s))).toHaveLength(Number(days));
    }
  });

  it("bewertet Interessenten transparent: heiß, warm, kalt", () => {
    expect(scoreQuizLead(base)).toMatchObject({ score: 75, tier: "hot" });
    expect(scoreQuizLead({ ...base, start: "month", obstacle: "nutrition" })).toMatchObject({ score: 55, tier: "warm" });
    expect(scoreQuizLead({ ...base, start: "later", days: "2", obstacle: "time" })).toMatchObject({ score: 5, tier: "cold" });
    expect(scoreQuizLead(base, { phone: true, message: true }).score).toBe(100);
  });

  it("liest Antworten aus der CRM-Zeile zurück", () => {
    const answers = { quiz_goal: "fat_loss", quiz_level: "beginner", quiz_days: "3", quiz_place: "home", quiz_obstacle: "motivation", quiz_start: "now" };
    expect(quizAnswersFromLead(answers)).toEqual(base);
    expect(quizAnswersFromLead({ message: "Hallo" })).toBeNull();
    expect(quizScoreOfLead({ source: "quiz", phone: null, q_start: "now", q_days: "3", q_obstacle: "motivation" })?.tier).toBe("hot");
    expect(quizScoreOfLead({ source: "website", phone: null, q_start: "now", q_days: "3", q_obstacle: "motivation" })).toBeNull();
  });
});
