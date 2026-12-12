import { z } from "zod";
import type { Question } from "@/lib/checkins/questions";

/**
 * Aufbereitung eines Check-ins für den KI-Assistenten (rein lokal, ohne Anbieterbindung, testbar).
 * Es werden nur Textantworten und zusammengefasste Kennzahlen übertragen – keine Fotos, Dateien, IDs oder Kontaktdaten.
 */

type AnswerValue = string | number | boolean | string[] | null | undefined;

export interface CheckinAiInput {
  locale: "de" | "en" | "tr";
  /** Vorname für die Anrede; wird vor der Übertragung durch einen Platzhalter ersetzt. */
  addressName?: string | null;
  title: string;
  dueDate: string;
  clientNote: string | null;
  callRequested: boolean;
  goals: string | null;
  questions: Question[];
  answers: Record<string, AnswerValue>;
  previous: { dueDate: string; answers: Record<string, AnswerValue> } | null;
  period: { from: string; to: string };
  report: {
    training: { sessions: number; perWeek: number; minutes: number; sets: number; avgRpe: number | null; topExercises: { name: string; sets: number; maxKg: number | null }[]; records: { name: string; kind: "e1rm" | "max_weight"; value: number }[] };
    weight: { first: number | null; last: number | null; count: number };
    habits: { title: string; logged: number; expected: number }[];
    nutrition: { daysLogged: number; avgKcal: number | null; avgProteinG: number | null };
    activities: { count: number; minutes: number };
  } | null;
}

const LANG = { de: "Deutsch", en: "English", tr: "Türkçe" } as const;
const MAX_TEXT = 1500;

function clip(s: string, n = MAX_TEXT) {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)} …` : t;
}

function fmt(q: Question, v: AnswerValue): string | null {
  if (q.kind === "photo" || q.kind === "file") return null; // Dateien werden nie übertragen
  if (v === undefined || v === null || v === "") return "–";
  if (typeof v === "boolean") return v ? "ja" : "nein";
  if (Array.isArray(v)) return clip(v.join(", "), 400);
  if (typeof v === "number") {
    if (q.kind === "scale" && q.config.max !== undefined) return `${v} / ${q.config.max}`;
    return q.config.unit ? `${v} ${q.config.unit}` : String(v);
  }
  return clip(v);
}

/** Text, der (nach Pseudonymisierung) an das Modell geht. */
export function buildCheckinContext(input: CheckinAiInput): string {
  const lines: string[] = [];
  lines.push(`Check-in: ${clip(input.title, 120)} (fällig ${input.dueDate})`);
  if (input.addressName?.trim()) lines.push(`Anrede der Person: ${clip(input.addressName, 60)}`);
  if (input.goals) lines.push(`Ziele der Person: ${clip(input.goals, 800)}`);
  if (input.callRequested) lines.push("Die Person wünscht ein Gespräch.");
  if (input.clientNote) lines.push(`Notiz der Person: ${clip(input.clientNote)}`);
  lines.push("", "Antworten (aktuell | vorheriger Check-in):");
  for (const q of input.questions) {
    const cur = fmt(q, input.answers[q.key]);
    if (cur === null) continue;
    const prev = input.previous ? fmt(q, input.previous.answers[q.key]) : null;
    lines.push(`- ${clip(q.label, 200)}: ${cur}${prev !== null && input.previous ? ` | ${prev}` : ""}`);
  }
  if (input.previous) lines.push(`(Vorheriger Check-in vom ${input.previous.dueDate})`);
  const r = input.report;
  if (r) {
    lines.push("", `Daten im Zeitraum ${input.period.from} bis ${input.period.to}:`);
    const tr = r.training;
    lines.push(`- Training: ${tr.sessions} Einheiten (${tr.perWeek}/Woche), ${tr.minutes} min, ${tr.sets} Arbeitssätze${tr.avgRpe != null ? `, Ø Belastung ${tr.avgRpe}` : ""}`);
    if (tr.topExercises.length) lines.push(`- Häufigste Übungen: ${tr.topExercises.slice(0, 6).map((e) => `${clip(e.name, 60)} (${e.sets} Sätze${e.maxKg != null ? `, max ${e.maxKg} kg` : ""})`).join("; ")}`);
    if (tr.records.length) lines.push(`- Neue Rekorde: ${tr.records.slice(0, 5).map((x) => `${clip(x.name, 60)} ${x.kind === "e1rm" ? "geschätztes 1RM" : "Höchstgewicht"} ${x.value} kg`).join("; ")}`);
    if (r.weight.count) lines.push(`- Körpergewicht: ${r.weight.first ?? "–"} → ${r.weight.last ?? "–"} kg (${r.weight.count} Messungen)`);
    if (r.habits.length) lines.push(`- Gewohnheiten: ${r.habits.slice(0, 8).map((h) => `${clip(h.title, 60)} ${h.logged}/${h.expected}`).join("; ")}`);
    lines.push(`- Ernährung: ${r.nutrition.daysLogged} Tage protokolliert${r.nutrition.avgKcal != null ? `, Ø ${Math.round(r.nutrition.avgKcal)} kcal` : ""}${r.nutrition.avgProteinG != null ? `, Ø ${Math.round(r.nutrition.avgProteinG)} g Protein` : ""}`);
    if (r.activities.count) lines.push(`- Cardio/Aktivitäten: ${r.activities.count} Einheiten, ${r.activities.minutes} min`);
  }
  return lines.join("\n");
}

/** Systemanweisung: Rolle, Grenzen und Ausgabesprache. Bewusst stabil (Prompt-Caching). */
export function systemPrompt(locale: CheckinAiInput["locale"]) {
  return [
    "Du unterstützt einen Fitness- und Ernährungscoach bei der Bearbeitung eines wöchentlichen Check-ins seiner Kundin bzw. seines Kunden.",
    "Du erstellst ausschließlich Entwürfe, die der Coach prüft, ändert und selbst versendet.",
    "Regeln:",
    "- Keine Diagnosen, keine Therapie-, Medikamenten-, Supplement-Dosierungs- oder Substanzempfehlungen. Bei Schmerzen, Verletzungen, Krankheit, Essstörungsanzeichen oder Medikamenten: setze medical_flag auf true und empfiehl im Antwortentwurf ärztliche bzw. fachliche Abklärung, ohne selbst zu bewerten.",
    "- Erfinde keine Daten. Beziehe dich nur auf die gelieferten Angaben; fehlt etwas, sag es.",
    "- Platzhalter wie [PERSON_1] stehen für Namen. Verwende sie unverändert, erfinde keine Namen und keine Platzhalter. Sprich die Person nur mit dem Platzhalter aus „Anrede der Person“ an; fehlt diese Zeile, ohne Namen.",
    "- Plananpassungen sind konkrete, kleine, begründete Vorschläge (z. B. Volumen, Übungsauswahl, Schritte, Mahlzeitenstruktur, Schlafroutine), keine kompletten Pläne.",
    "- Antwortentwurf: wertschätzend, konkret, motivierend, ohne Floskeln, ohne Bewertung des Körpers, höchstens 180 Wörter, Du-Form, in der Ich-Form des Coaches.",
    `- Schreibe alle Texte auf ${LANG[locale]}.`,
  ].join("\n");
}

export const PLAN_AREAS = ["training", "nutrition", "habits", "recovery", "other"] as const;

/** JSON-Schema für strukturierte Ausgabe (vom Anbieter erzwungen) – Zod prüft zusätzlich lokal. */
export const CHECKIN_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "highlights", "reply_draft", "plan_suggestions", "medical_flag"],
  properties: {
    summary: { type: "string", description: "Zusammenfassung in 2–4 Sätzen" },
    highlights: { type: "array", items: { type: "string" }, description: "Auffälligkeiten, Veränderungen, offene Fragen (max. 6)" },
    reply_draft: { type: "string", description: "Antwortentwurf an die Person" },
    plan_suggestions: {
      type: "array",
      description: "0–5 Vorschläge für Plananpassungen",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["area", "suggestion", "reason"],
        properties: {
          area: { type: "string", enum: [...PLAN_AREAS] },
          suggestion: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
    medical_flag: { type: "boolean", description: "true, wenn medizinische Abklärung nahegelegt werden sollte" },
  },
} as const;

export const checkinOutputSchema = z.object({
  summary: z.string().max(3000),
  highlights: z.array(z.string().max(500)).max(10),
  reply_draft: z.string().max(5000),
  plan_suggestions: z.array(z.object({ area: z.enum(PLAN_AREAS), suggestion: z.string().max(800), reason: z.string().max(800) })).max(8),
  medical_flag: z.boolean(),
});
export type CheckinAiOutput = z.infer<typeof checkinOutputSchema>;

/** Platzhalter in allen Textfeldern lokal zurückübersetzen. */
export function mapOutput(out: CheckinAiOutput, fn: (s: string) => string): CheckinAiOutput {
  return {
    summary: fn(out.summary),
    highlights: out.highlights.map(fn),
    reply_draft: fn(out.reply_draft),
    plan_suggestions: out.plan_suggestions.map((p) => ({ area: p.area, suggestion: fn(p.suggestion), reason: fn(p.reason) })),
    medical_flag: out.medical_flag,
  };
}
