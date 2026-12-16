/**
 * Abbruch-Radar: regelbasierte Risikobewertung je Kunde (keine KI, keine laufenden Kosten).
 * Eingabe sind die Rohsignale aus der RPC client_churn_signals, Ausgabe Punkte, Stufe und Gründe.
 */

export type ChurnSignals = {
  created_at: string;
  coaching_start: string | null;
  last_activity_at: string | null;
  checkins_due_28: number;
  checkins_missed_28: number;
  workouts_14: number;
  workouts_prev_28: number;
  nutrition_days_14: number;
  nutrition_days_prev_28: number;
  mood_avg_7: number | string | null;
  mood_count_7: number;
  mood_avg_prev_21: number | string | null;
  payment_issues: number;
  last_rating: number | string | null;
  contract_end: string | null;
  last_staff_message_at: string | null;
};

export const CHURN_REASONS = [
  "inactive", "noActivity", "missedCheckins", "trainingDrop", "nutritionDrop", "moodDrop", "lowMood",
  "paymentIssue", "lowRating", "contractEnds",
] as const;
export type ChurnReasonKey = (typeof CHURN_REASONS)[number];
export type ChurnReason = { key: ChurnReasonKey; points: number; params: Record<string, string | number> };
/** Gründe mit eigenem Nachrichtenvorschlag. */
export type ChurnMessageKey = Exclude<ChurnReasonKey, "lowMood">;
export type ChurnLevel = "high" | "medium" | "low";
export type ChurnResult = { score: number; level: ChurnLevel; reasons: ChurnReason[]; contactedRecently: boolean };

export const CHURN_THRESHOLDS = { high: 50, medium: 25 } as const;
/** Kontakt durch den Coach innerhalb dieser Tage gilt als „bereits angesprochen“. */
export const CONTACT_DAYS = 7;

const DAY = 86_400_000;
const num = (v: number | string | null | undefined) => (v == null || v === "" ? null : Number(v));
const round1 = (n: number) => Math.round(n * 10) / 10;
const daysBetween = (from: string, now: number) => Math.floor((now - Date.parse(from)) / DAY);

export function scoreChurn(s: ChurnSignals, now: number, today: string): ChurnResult {
  const reasons: ChurnReason[] = [];
  const add = (key: ChurnReasonKey, points: number, params: Record<string, string | number> = {}) => reasons.push({ key, points, params });

  // In den ersten 7 Tagen gibt es noch keine Gewohnheiten, an denen ein Rückgang messbar wäre
  // Maßgeblich ist der Coaching-Start (bei importierten Kunden oft lange vor dem Anlegen), sonst das Anlegedatum
  const startedAt = s.coaching_start ? `${s.coaching_start}T00:00:00Z` : s.created_at;
  const tenureDays = daysBetween(startedAt, now);
  const settled = tenureDays >= 7;

  // 1. Aktivität in der App
  if (s.last_activity_at) {
    const idle = daysBetween(s.last_activity_at, now);
    if (idle >= 21) add("inactive", 30, { days: idle });
    else if (idle >= 14) add("inactive", 22, { days: idle });
    else if (idle >= 7) add("inactive", 12, { days: idle });
  } else if (settled) {
    add("noActivity", 25, { days: tenureDays });
  }

  // 2. Ausgelassene Check-ins (fällig in den letzten 28 Tagen, noch offen)
  if (s.checkins_missed_28 > 0) {
    const pts = s.checkins_missed_28 >= 3 ? 28 : s.checkins_missed_28 === 2 ? 20 : 12;
    add("missedCheckins", pts, { count: s.checkins_missed_28, due: s.checkins_due_28 });
  }

  // 3. Training: aktuelle 14 Tage gegen den Schnitt der 28 Tage davor (auf 14 Tage gerechnet)
  const trainBase = s.workouts_prev_28 / 2;
  if (settled && trainBase >= 2 && s.workouts_14 <= trainBase / 2) {
    add("trainingDrop", s.workouts_14 === 0 ? 20 : 14, { now: s.workouts_14, before: round1(trainBase) });
  }

  // 4. Ernährungstagebuch: Tage mit Einträgen
  const nutriBase = s.nutrition_days_prev_28 / 2;
  if (settled && nutriBase >= 4 && s.nutrition_days_14 <= nutriBase / 2) {
    add("nutritionDrop", s.nutrition_days_14 === 0 ? 14 : 10, { now: s.nutrition_days_14, before: round1(nutriBase) });
  }

  // 5. Stimmung und Energie aus dem täglichen Check (1–5)
  const mood = num(s.mood_avg_7);
  const moodPrev = num(s.mood_avg_prev_21);
  if (mood != null && s.mood_count_7 >= 2) {
    if (mood <= 2) add("lowMood", 15, { avg: round1(mood) });
    else if (moodPrev != null && moodPrev - mood >= 0.8) add("moodDrop", 12, { now: round1(mood), before: round1(moodPrev) });
  }

  // 6. Zahlungsprobleme
  if (s.payment_issues > 0) add("paymentIssue", 20, { count: s.payment_issues });

  // 7. Schlechte Bewertung in einer Umfrage (letzte 90 Tage)
  const rating = num(s.last_rating);
  if (rating != null && rating <= 2) add("lowRating", 12, { rating });

  // 8. Vertrag endet bald: verstärkt andere Signale, allein aber kein Alarm
  if (s.contract_end && s.contract_end >= today) {
    const left = Math.round((Date.parse(`${s.contract_end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
    if (left <= 30) add("contractEnds", reasons.length ? 10 : 5, { date: s.contract_end, days: left });
  }

  reasons.sort((a, b) => b.points - a.points);
  const score = Math.min(100, reasons.reduce((sum, r) => sum + r.points, 0));
  const level: ChurnLevel = score >= CHURN_THRESHOLDS.high ? "high" : score >= CHURN_THRESHOLDS.medium ? "medium" : "low";
  const contactedRecently = !!s.last_staff_message_at && now - Date.parse(s.last_staff_message_at) < CONTACT_DAYS * DAY;
  return { score, level, reasons, contactedRecently };
}

/** Grund, nach dem sich der Nachrichtenvorschlag richtet (stärkster Grund, „Vertrag endet“ nur wenn allein). */
export function messageReason(reasons: ChurnReason[]): ChurnMessageKey {
  const main = reasons.find((r) => r.key !== "contractEnds") ?? reasons[0];
  if (!main) return "inactive";
  return main.key === "lowMood" ? "moodDrop" : main.key;
}

const LEVEL_ORDER: Record<ChurnLevel, number> = { high: 0, medium: 1, low: 2 };
/** Sortierung: nicht kontaktiert vor kontaktiert, dann Stufe, dann Punkte. */
export function compareChurn(a: ChurnResult, b: ChurnResult) {
  return Number(a.contactedRecently) - Number(b.contactedRecently) || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.score - a.score;
}

/** Parameter eines Grundes für die Anzeige: Kommazahlen mit einer Nachkommastelle in der Sprache der Oberfläche. */
export function reasonParams(params: Record<string, string | number>, fmt: (n: number) => string): Record<string, string | number> {
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "number" && !Number.isInteger(v) ? fmt(v) : v]));
}
