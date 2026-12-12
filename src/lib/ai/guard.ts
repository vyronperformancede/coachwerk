/**
 * Schutzregeln für einen späteren KI-Assistenten (ohne Anbieterbindung, rein lokal).
 * - Anfragen zu Diagnosen, Therapie, Medikamenten, Peptiden, Substanzen oder Dosierungen werden abgelehnt.
 * - Vor einer Übertragung werden Namen, Kontaktdaten und Kennungen pseudonymisiert.
 */

export const AI_FEATURES = [
  "training_draft", "exercise_alternatives", "structure_notes", "summarize_checkins",
  "summarize_training", "feedback_draft", "message_draft", "create_tasks", "info_material", "lab_import",
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

const PROHIBITED = [
  /\bdiagnos/i, /\btherapie|\btherapy|\btreatment|\bbehandlungsplan/i,
  /\bmedikament|\bmedication|\barzneimittel|\bdrug(s)?\b/i,
  /\bpeptid|\bpeptide/i, /\bsteroid|\banabolik|\banabolic|\btestosteron|\btrenbolon|\bhgh\b|\binsulin\b|\bsarms?\b/i,
  /\bdosier|\bdosage|\bdosis\b|\bdose\b|\bmg\s*\/\s*(tag|day|woche|week)|\bi\.?e\.?\s*\/\s*(tag|day)/i,
];

/** true, wenn die Anfrage in einen ausgeschlossenen (medizinischen/Substanz-)Bereich fällt. */
export function isProhibitedRequest(text: string) {
  return PROHIBITED.some((r) => r.test(text));
}

/**
 * Ersetzt bekannte Namen sowie E-Mail-Adressen, Telefonnummern, URLs und UUIDs durch Platzhalter.
 * Gibt die Zuordnung zurück, damit Platzhalter in der Antwort lokal wieder ersetzt werden können.
 */
export function pseudonymize(text: string, names: string[] = []) {
  const map: Record<string, string> = {};
  let out = text;
  let i = 0;
  const replace = (pattern: RegExp, prefix: string) => {
    out = out.replace(pattern, (m) => {
      const existing = Object.entries(map).find(([, v]) => v === m)?.[0];
      if (existing) return existing;
      const key = `[${prefix}_${++i}]`;
      map[key] = m;
      return key;
    });
  };
  replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "EMAIL");
  replace(/https?:\/\/\S+/g, "URL");
  replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "ID");
  replace(/(?:\+|\b0)\d[\d\s/-]{6,}\d/g, "PHONE");
  for (const name of names.map((n) => n.trim()).filter((n) => n.length >= 2).sort((a, b) => b.length - a.length)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    replace(new RegExp(`\\b${escaped}\\b`, "gi"), "PERSON");
  }
  return { text: out, map };
}

/**
 * Platzhalter in einer Antwort wieder durch die Originalwerte ersetzen (nur lokal).
 * Unbekannte Platzhalter (vom Modell erfunden) werden nie angezeigt: Namen werden durch `fallbackName` ersetzt
 * (oder entfernt), alle anderen entfernt.
 */
export function restore(text: string, map: Record<string, string>, fallbackName?: string | null) {
  return text
    .replace(/\[(EMAIL|URL|ID|PHONE|PERSON|KONTAKT)(?:_\d+)?\]/g, (k, kind: string) => map[k] ?? (kind === "PERSON" ? fallbackName?.trim() ?? "" : ""))
    .replace(/ +([,.!?;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ");
}
