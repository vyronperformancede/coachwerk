import { describe, expect, it } from "vitest";
import { compareChurn, messageReason, scoreChurn, type ChurnSignals } from "./churn-radar";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const TODAY = "2026-12-16";
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

const engaged: ChurnSignals = {
  created_at: daysAgo(120), coaching_start: null, last_activity_at: daysAgo(1),
  checkins_due_28: 4, checkins_missed_28: 0, workouts_14: 6, workouts_prev_28: 12,
  nutrition_days_14: 12, nutrition_days_prev_28: 24, mood_avg_7: "4.00", mood_count_7: 5, mood_avg_prev_21: "4.10",
  payment_issues: 0, last_rating: null, contract_end: null, last_staff_message_at: null,
};

describe("Abbruch-Radar", () => {
  it("aktiver Kunde ohne Signale: kein Risiko", () => {
    expect(scoreChurn(engaged, NOW, TODAY)).toEqual({ score: 0, level: "low", reasons: [], contactedRecently: false });
  });

  it("lange inaktiv, Check-ins verpasst, Training eingebrochen: hohes Risiko, stärkster Grund zuerst", () => {
    const r = scoreChurn({ ...engaged, last_activity_at: daysAgo(22), checkins_missed_28: 3, workouts_14: 0, nutrition_days_14: 0 }, NOW, TODAY);
    expect(r.level).toBe("high");
    expect(r.score).toBe(92);
    expect(r.reasons.map((x) => x.key)).toEqual(["inactive", "missedCheckins", "trainingDrop", "nutritionDrop"]);
    expect(r.reasons[0].params).toEqual({ days: 22 });
  });

  it("ein verpasster Check-in plus 8 Tage inaktiv: mittleres Risiko", () => {
    const r = scoreChurn({ ...engaged, last_activity_at: daysAgo(8), checkins_missed_28: 1 }, NOW, TODAY);
    expect(r).toMatchObject({ score: 24, level: "low" });
    const r2 = scoreChurn({ ...engaged, last_activity_at: daysAgo(8), checkins_missed_28: 2 }, NOW, TODAY);
    expect(r2).toMatchObject({ score: 32, level: "medium" });
  });

  it("Rückgang nur bei vorheriger Gewohnheit: wer nie trainiert hat, bekommt keinen Trainingsabfall", () => {
    const r = scoreChurn({ ...engaged, workouts_14: 0, workouts_prev_28: 2, nutrition_days_14: 0, nutrition_days_prev_28: 4 }, NOW, TODAY);
    expect(r.reasons).toEqual([]);
    const r2 = scoreChurn({ ...engaged, workouts_14: 2, workouts_prev_28: 12 }, NOW, TODAY);
    expect(r2.reasons).toEqual([{ key: "trainingDrop", points: 14, params: { now: 2, before: 6 } }]);
  });

  it("Stimmung: sehr niedrig oder deutlich gesunken; weniger als 2 Einträge zählen nicht", () => {
    expect(scoreChurn({ ...engaged, mood_avg_7: "1.50" }, NOW, TODAY).reasons[0]).toMatchObject({ key: "lowMood", points: 15 });
    expect(scoreChurn({ ...engaged, mood_avg_7: 3, mood_avg_prev_21: 4.2 }, NOW, TODAY).reasons[0]).toMatchObject({ key: "moodDrop", params: { now: 3, before: 4.2 } });
    expect(scoreChurn({ ...engaged, mood_avg_7: 1, mood_count_7: 1 }, NOW, TODAY).reasons).toEqual([]);
  });

  it("Coaching-Start zählt vor dem Anlegedatum (importierte Kunden)", () => {
    expect(scoreChurn({ ...engaged, created_at: daysAgo(0), coaching_start: "2026-11-01", workouts_14: 0 }, NOW, TODAY).reasons[0]).toMatchObject({ key: "trainingDrop" });
    expect(scoreChurn({ ...engaged, created_at: daysAgo(30), coaching_start: "2026-12-14", last_activity_at: null }, NOW, TODAY).reasons).toEqual([]);
  });

  it("neue Kunden: in der ersten Woche keine Inaktivitätswarnung ohne Login", () => {
    expect(scoreChurn({ ...engaged, created_at: daysAgo(3), last_activity_at: null }, NOW, TODAY).reasons).toEqual([]);
    expect(scoreChurn({ ...engaged, created_at: daysAgo(10), last_activity_at: null }, NOW, TODAY).reasons[0]).toMatchObject({ key: "noActivity", points: 25 });
  });

  it("Vertragsende allein ist nur ein Hinweis, zusammen mit anderen Signalen stärker", () => {
    const alone = scoreChurn({ ...engaged, contract_end: "2026-12-30" }, NOW, TODAY);
    expect(alone).toMatchObject({ score: 5, level: "low" });
    expect(alone.reasons[0].params).toEqual({ date: "2026-12-30", days: 14 });
    const withPay = scoreChurn({ ...engaged, contract_end: "2026-12-30", payment_issues: 1 }, NOW, TODAY);
    expect(withPay).toMatchObject({ score: 30, level: "medium" });
    expect(scoreChurn({ ...engaged, contract_end: "2027-03-01" }, NOW, TODAY).reasons).toEqual([]);
  });

  it("Nachrichtenvorschlag folgt dem stärksten Grund, nicht dem Vertragsende", () => {
    const r = scoreChurn({ ...engaged, contract_end: "2026-12-20", last_rating: "2", payment_issues: 0 }, NOW, TODAY);
    expect(messageReason(r.reasons)).toBe("lowRating");
    expect(messageReason(scoreChurn({ ...engaged, contract_end: "2026-12-20" }, NOW, TODAY).reasons)).toBe("contractEnds");
    expect(messageReason([{ key: "noActivity", points: 25, params: {} }])).toBe("noActivity");
    expect(messageReason([{ key: "lowMood", points: 15, params: {} }])).toBe("moodDrop");
  });

  it("kürzlich angesprochene Kunden rutschen nach unten", () => {
    const a = scoreChurn({ ...engaged, last_activity_at: daysAgo(30), last_staff_message_at: daysAgo(2) }, NOW, TODAY);
    const b = scoreChurn({ ...engaged, last_activity_at: daysAgo(10), checkins_missed_28: 2 }, NOW, TODAY);
    expect(a.contactedRecently).toBe(true);
    expect([a, b].sort(compareChurn)[0]).toBe(b);
    expect(scoreChurn({ ...engaged, last_staff_message_at: daysAgo(8) }, NOW, TODAY).contactedRecently).toBe(false);
  });
});
