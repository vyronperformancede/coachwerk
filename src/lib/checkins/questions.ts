import { z } from "zod";

export const QUESTION_KINDS = ["number", "scale", "short_text", "long_text", "yes_no", "single_choice", "multi_choice", "photo", "file"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const CHECKIN_STATUSES = ["open", "submitted", "reviewed", "completed"] as const;
export type CheckinStatus = (typeof CHECKIN_STATUSES)[number];

export interface QuestionConfig {
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  minLabel?: string;
  maxLabel?: string;
  choices?: string[];
}
export interface Question {
  key: string;
  kind: QuestionKind;
  label: string;
  help?: string | null;
  required: boolean;
  config: QuestionConfig;
  metric_key?: string | null;
}

const keySchema = z.string().regex(/^[a-z0-9_]{1,40}$/);
const short = (max: number) => z.string().trim().max(max);

export const questionSchema = z.object({
  key: keySchema,
  kind: z.enum(QUESTION_KINDS),
  label: z.string().trim().min(1).max(200),
  help: short(500).optional().nullable(),
  required: z.boolean(),
  metric_key: keySchema.optional().nullable(),
  config: z.object({
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().max(1000).optional(),
    unit: short(12).optional(),
    minLabel: short(40).optional(),
    maxLabel: short(40).optional(),
    choices: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  }),
}).superRefine((q, ctx) => {
  const { min, max, choices } = q.config;
  if (min !== undefined && max !== undefined && min >= max) ctx.addIssue({ code: "custom", path: ["config", "max"], message: "checkins.editor.errorRange" });
  if (q.kind === "scale" && (min === undefined || max === undefined || max - min > 100)) {
    ctx.addIssue({ code: "custom", path: ["config", "max"], message: "checkins.editor.errorScale" });
  }
  if ((q.kind === "single_choice" || q.kind === "multi_choice")) {
    if (!choices || choices.length < 2) ctx.addIssue({ code: "custom", path: ["config", "choices"], message: "checkins.editor.errorChoices" });
    else if (new Set(choices).size !== choices.length) ctx.addIssue({ code: "custom", path: ["config", "choices"], message: "checkins.editor.errorChoicesUnique" });
  }
});

export const templateSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(120),
  description: short(2000),
  questions: z.array(questionSchema).min(1).max(60),
}).superRefine((t, ctx) => {
  const keys = t.questions.map((q) => q.key);
  if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", path: ["questions"], message: "checkins.editor.errorDuplicateKey" });
});
export type TemplateInput = z.infer<typeof templateSchema>;

/**
 * Vordefinierte Fragen. Bezeichnungen kommen aus i18n (checkins.presets.<id>),
 * metric_key verbindet Antworten mit dem Fortschrittsmodul.
 */
export interface Preset { id: string; kind: QuestionKind; config: QuestionConfig; metric?: boolean }
const scale10: QuestionConfig = { min: 1, max: 10, step: 1 };
const cm: QuestionConfig = { min: 10, max: 300, step: 0.1, unit: "cm" };
export const PRESETS: Preset[] = [
  { id: "weight", kind: "number", config: { min: 20, max: 400, step: 0.1, unit: "kg" }, metric: true },
  { id: "waist", kind: "number", config: cm, metric: true },
  { id: "hip", kind: "number", config: cm, metric: true },
  { id: "chest", kind: "number", config: cm, metric: true },
  { id: "arm", kind: "number", config: cm, metric: true },
  { id: "thigh", kind: "number", config: cm, metric: true },
  { id: "calf", kind: "number", config: cm, metric: true },
  { id: "training_adherence", kind: "scale", config: scale10, metric: true },
  { id: "nutrition_adherence", kind: "scale", config: scale10, metric: true },
  { id: "sleep_hours", kind: "number", config: { min: 0, max: 24, step: 0.5, unit: "h" }, metric: true },
  { id: "sleep_quality", kind: "scale", config: scale10, metric: true },
  { id: "energy", kind: "scale", config: scale10, metric: true },
  { id: "stress", kind: "scale", config: scale10, metric: true },
  { id: "motivation", kind: "scale", config: scale10, metric: true },
  { id: "hunger", kind: "scale", config: scale10, metric: true },
  { id: "digestion", kind: "scale", config: scale10, metric: true },
  { id: "recovery", kind: "scale", config: scale10, metric: true },
  { id: "soreness", kind: "scale", config: scale10, metric: true },
  { id: "wellbeing", kind: "scale", config: scale10, metric: true },
  { id: "steps", kind: "number", config: { min: 0, max: 100000, step: 1 }, metric: true },
  { id: "cardio_sessions", kind: "number", config: { min: 0, max: 50, step: 1 }, metric: true },
  { id: "photo_front", kind: "photo", config: {} },
  { id: "photo_side", kind: "photo", config: {} },
  { id: "photo_back", kind: "photo", config: {} },
  { id: "week_review", kind: "long_text", config: {} },
];
export const DEFAULT_TEMPLATE_PRESETS = [
  "weight", "waist", "training_adherence", "nutrition_adherence", "sleep_hours", "sleep_quality", "energy", "stress",
  "motivation", "hunger", "digestion", "recovery", "steps", "photo_front", "photo_side", "photo_back", "week_review",
];

export function presetQuestion(p: Preset, label: string, existingKeys: Set<string>): Question {
  const key = uniqueKey(p.id, existingKeys);
  return { key, kind: p.kind, label, required: p.id === "weight", config: { ...p.config }, metric_key: p.metric ? p.id : null };
}

export function uniqueKey(base: string, existing: Set<string>): string {
  const clean = base.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 34) || "q";
  if (!existing.has(clean)) return clean;
  for (let i = 2; ; i++) if (!existing.has(`${clean}_${i}`)) return `${clean}_${i}`;
}

// ---------------------------------------------------------------------------
// Antworten
// ---------------------------------------------------------------------------
export type AnswerValue = number | string | boolean | string[] | null;
export type Answers = Record<string, AnswerValue>;

export interface AnswerRow {
  question_key: string;
  value_number: number | null;
  value_text: string | null;
  value_bool: boolean | null;
  value_choices: string[] | null;
}

export function rowValue(r: AnswerRow): AnswerValue {
  if (r.value_number !== null) return Number(r.value_number);
  if (r.value_text !== null) return r.value_text;
  if (r.value_bool !== null) return r.value_bool;
  if (r.value_choices !== null) return r.value_choices;
  return null;
}

/** Fehlende Pflichtantworten (clientseitige Vorprüfung; maßgeblich ist die Prüfung in der Datenbank). */
export function missingRequired(questions: Question[], answers: Answers): string[] {
  return questions.filter((q) => q.required).filter((q) => {
    const v = answers[q.key];
    return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
  }).map((q) => q.key);
}

/** Differenz zweier Zahlenantworten (aktuell − vorherig), sonst null. */
export function numericDelta(current: AnswerValue | undefined, previous: AnswerValue | undefined): number | null {
  if (typeof current !== "number" || typeof previous !== "number") return null;
  return Math.round((current - previous) * 1000) / 1000;
}

// ---------------------------------------------------------------------------
// Termine
// ---------------------------------------------------------------------------
const toDay = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const fromDay = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);

/** Nächster Fälligkeitstermin ab (einschließlich) `today` für Starttag + Intervall. */
export function nextDueDate(startDate: string, intervalDays: number, today: string): string {
  const s = toDay(startDate);
  const t = toDay(today);
  if (t <= s) return startDate;
  const k = Math.ceil((t - s) / intervalDays);
  return fromDay(s + k * intervalDays);
}

export function isOverdue(status: CheckinStatus, dueDate: string, today: string): boolean {
  return status === "open" && dueDate < today;
}
