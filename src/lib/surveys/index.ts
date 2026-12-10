import { z } from "zod";

/** Freiwillige Kundenbefragungen: Fragetypen, Vorlagen und Validierung der Antworten. */
export const SURVEY_KINDS = ["satisfaction", "feedback", "exit"] as const;
export type SurveyKind = (typeof SURVEY_KINDS)[number];
export const QUESTION_KINDS = ["rating", "nps", "text", "choice"] as const;

export interface SurveyQuestion { key: string; kind: (typeof QUESTION_KINDS)[number]; label: string; required: boolean; choices?: string[] }

export const surveyQuestionSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  kind: z.enum(QUESTION_KINDS),
  label: z.string().trim().min(1).max(300),
  required: z.boolean(),
  choices: z.array(z.string().trim().min(1).max(120)).max(15).optional(),
}).refine((q) => q.kind !== "choice" || (q.choices?.length ?? 0) >= 2);
export const surveyQuestionsSchema = z.array(surveyQuestionSchema).min(1).max(30)
  .refine((qs) => new Set(qs.map((q) => q.key)).size === qs.length);

/** Vorlagen (Texte kommen aus den Übersetzungen; hier nur Struktur und Schlüssel). */
export function presetQuestions(kind: SurveyKind, label: (k: string) => string, reasons: string[]): SurveyQuestion[] {
  if (kind === "satisfaction") return [
    { key: "rating", kind: "rating", label: label("rating"), required: true },
    { key: "nps", kind: "nps", label: label("nps"), required: false },
    { key: "good", kind: "text", label: label("good"), required: false },
    { key: "improve", kind: "text", label: label("improve"), required: false },
  ];
  if (kind === "feedback") return [
    { key: "rating", kind: "rating", label: label("rating"), required: false },
    { key: "feedback", kind: "text", label: label("feedback"), required: true },
  ];
  return [
    { key: "reason", kind: "choice", label: label("reason"), required: false, choices: reasons },
    { key: "comment", kind: "text", label: label("comment"), required: false },
    { key: "rating", kind: "rating", label: label("rating"), required: false },
  ];
}

export type SurveyAnswers = Record<string, string | number>;

/** Prüft Antworten gegen den Fragen-Snapshot; unbekannte Schlüssel werden verworfen. */
export function validateAnswers(questions: SurveyQuestion[], raw: Record<string, unknown>): { ok: true; answers: SurveyAnswers } | { ok: false; missing: string[] } {
  const answers: SurveyAnswers = {};
  const missing: string[] = [];
  for (const q of questions) {
    const v = raw[q.key];
    const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v);
    if (!s) { if (q.required) missing.push(q.key); continue; }
    if (q.kind === "rating" || q.kind === "nps") {
      const n = Number(s);
      const max = q.kind === "rating" ? 5 : 10, min = q.kind === "rating" ? 1 : 0;
      if (!Number.isInteger(n) || n < min || n > max) { missing.push(q.key); continue; }
      answers[q.key] = n;
    } else if (q.kind === "choice") {
      if (!q.choices?.includes(s)) { missing.push(q.key); continue; }
      answers[q.key] = s;
    } else {
      answers[q.key] = s.slice(0, 2000);
    }
  }
  return missing.length ? { ok: false, missing } : { ok: true, answers };
}

/** Kennzahlen einer Befragung: Ø Bewertung, NPS (nur mit ≥ 1 Antwort), Antwortquote. */
export function surveyStats(rows: { answers: SurveyAnswers | null; responded_at: string | null; declined_at: string | null }[]) {
  const answered = rows.filter((r) => r.responded_at && r.answers);
  const ratings = answered.map((r) => r.answers!.rating).filter((x): x is number => typeof x === "number");
  const nps = answered.map((r) => r.answers!.nps).filter((x): x is number => typeof x === "number");
  const promoters = nps.filter((x) => x >= 9).length, detractors = nps.filter((x) => x <= 6).length;
  return {
    sent: rows.length,
    answered: answered.length,
    declined: rows.filter((r) => r.declined_at).length,
    responseRate: rows.length ? answered.length / rows.length : null,
    avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
    nps: nps.length ? Math.round(((promoters - detractors) / nps.length) * 100) : null,
  };
}
