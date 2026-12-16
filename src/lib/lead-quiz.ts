/**
 * Lead-Quiz der Coach-Website: feste Fragen, regelbasierte Plan-Vorschau und Lead-Bewertung.
 * Reine Funktionen (Server und Browser), keine KI, keine Speicherung.
 */

export const QUIZ_QUESTIONS = {
  goal: ["fat_loss", "muscle_gain", "fitness", "health", "performance"],
  level: ["beginner", "intermediate", "advanced"],
  days: ["2", "3", "4", "5"],
  place: ["gym", "home", "outdoor"],
  obstacle: ["time", "motivation", "nutrition", "knowledge"],
  start: ["now", "month", "later"],
} as const;

export type QuizKey = keyof typeof QUIZ_QUESTIONS;
export const QUIZ_KEYS = Object.keys(QUIZ_QUESTIONS) as QuizKey[];
export type QuizAnswers = { [K in QuizKey]: (typeof QUIZ_QUESTIONS)[K][number] };

export function isQuizAnswers(v: unknown): v is QuizAnswers {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return QUIZ_KEYS.every((k) => typeof o[k] === "string" && (QUIZ_QUESTIONS[k] as readonly string[]).includes(o[k] as string));
}

/** Antworten aus einem CRM-Interessenten (Schlüssel quiz_*) zurücklesen. */
export function quizAnswersFromLead(answers: Record<string, unknown> | null | undefined): QuizAnswers | null {
  if (!answers) return null;
  const v = Object.fromEntries(QUIZ_KEYS.map((k) => [k, answers[`quiz_${k}`]]));
  return isQuizAnswers(v) ? v : null;
}

export type SessionKind = "full" | "upper" | "lower" | "push" | "pull" | "legs" | "cardio" | "intervals" | "mobility" | "rest";

export interface QuizPreview {
  split: "full2" | "full3" | "upperLower" | "upperLowerFull" | "ppl";
  week: SessionKind[]; // Mo–So
  minutes: "short" | "normal";
  steps: number;
  equipment: QuizAnswers["place"];
  nutrition: QuizAnswers["goal"];
  tip: QuizAnswers["obstacle"];
  phase: QuizAnswers["level"];
}

// Trainingstage gleichmäßig über die Woche verteilen (Index 0 = Montag)
const DAY_SLOTS: Record<QuizAnswers["days"], number[]> = { "2": [0, 3], "3": [0, 2, 4], "4": [0, 1, 3, 4], "5": [0, 1, 2, 4, 5] };

export function buildQuizPreview(a: QuizAnswers): QuizPreview {
  const days = Number(a.days);
  let split: QuizPreview["split"];
  let sessions: SessionKind[];
  if (days === 2) { split = "full2"; sessions = ["full", "full"]; }
  else if (days === 3) { split = "full3"; sessions = ["full", "full", "full"]; }
  else if (days === 4) { split = "upperLower"; sessions = ["upper", "lower", "upper", "lower"]; }
  else if (a.level === "beginner") { split = "upperLowerFull"; sessions = ["upper", "lower", "full", "upper", "lower"]; }
  else { split = "ppl"; sessions = ["push", "pull", "legs", "upper", "lower"]; }

  const week: SessionKind[] = Array(7).fill("rest");
  DAY_SLOTS[a.days].forEach((d, i) => { week[d] = sessions[i]; });
  // Ausdauer/Beweglichkeit auf freie Tage legen – je nach Ziel, Sonntag bleibt Ruhetag
  const extra: SessionKind[] = a.goal === "fat_loss" ? ["cardio", "cardio"]
    : a.goal === "performance" ? ["intervals", "mobility"]
    : a.goal === "fitness" ? ["cardio"]
    : ["mobility"];
  const free = [1, 2, 3, 4, 5].filter((d) => week[d] === "rest");
  extra.slice(0, days >= 5 ? 1 : 2).forEach((kind, i) => { if (free[i] !== undefined) week[free[i]] = kind; });

  return {
    split, week,
    minutes: a.obstacle === "time" ? "short" : "normal",
    steps: a.goal === "fat_loss" ? 10000 : a.goal === "health" ? 7000 : 8000,
    equipment: a.place, nutrition: a.goal, tip: a.obstacle, phase: a.level,
  };
}

export type LeadTier = "hot" | "warm" | "cold";
export type ScoreReason = "startNow" | "startMonth" | "startLater" | "days" | "needsCoach" | "nutritionHelp" | "phone" | "message";

/**
 * Transparente Punkte (0–100) für das Team: Wie bald, wie verbindlich, wie sehr Betreuung gebraucht wird.
 * Heiß ab 70, warm ab 45.
 */
export function scoreQuizLead(a: Pick<QuizAnswers, "start" | "days" | "obstacle">, extras: { phone?: boolean; message?: boolean } = {}) {
  const reasons: { key: ScoreReason; points: number }[] = [];
  const add = (key: ScoreReason, points: number) => reasons.push({ key, points });
  if (a.start === "now") add("startNow", 40); else if (a.start === "month") add("startMonth", 25); else add("startLater", 5);
  if (Number(a.days) >= 3) add("days", 15);
  if (a.obstacle === "motivation" || a.obstacle === "knowledge") add("needsCoach", 20);
  else if (a.obstacle === "nutrition") add("nutritionHelp", 15);
  if (extras.phone) add("phone", 15);
  if (extras.message) add("message", 10);
  const score = Math.min(100, reasons.reduce((s, r) => s + r.points, 0));
  const tier: LeadTier = score >= 70 ? "hot" : score >= 45 ? "warm" : "cold";
  return { score, tier, reasons };
}

/** Bewertung direkt aus einer Interessenten-Zeile (Liste: nur die nötigen JSON-Felder). */
export function quizScoreOfLead(l: { source: string; phone: string | null; q_start?: unknown; q_days?: unknown; q_obstacle?: unknown; q_message?: unknown }) {
  if (l.source !== "quiz") return null;
  const a = { start: l.q_start, days: l.q_days, obstacle: l.q_obstacle };
  if (!(QUIZ_QUESTIONS.start as readonly unknown[]).includes(a.start) || !(QUIZ_QUESTIONS.days as readonly unknown[]).includes(a.days)
    || !(QUIZ_QUESTIONS.obstacle as readonly unknown[]).includes(a.obstacle)) return null;
  return scoreQuizLead(a as Pick<QuizAnswers, "start" | "days" | "obstacle">, { phone: !!l.phone, message: typeof l.q_message === "string" && l.q_message.length > 0 });
}
