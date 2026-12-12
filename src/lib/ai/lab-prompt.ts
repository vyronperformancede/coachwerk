import { z } from "zod";

/**
 * Laborbefund per KI auslesen – Prompt, Ausgabeschema und Nachbearbeitung (rein lokal, testbar).
 * Die KI liefert nur Messwert, Wert, Einheit und Referenzbereich – keine Bewertung, Diagnose oder Empfehlung.
 * Das Ergebnis ist immer ein Vorschlag, den der Kunde prüft und bestätigt.
 */

export const LAB_MAX_ROWS = 80;

/** JSON-Schema für die strukturierte Ausgabe (keine Freitext-Felder außer den Messwert-Angaben). */
export const LAB_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_lab_report", "measured_on", "lab_name", "results"],
  properties: {
    is_lab_report: { type: "boolean", description: "true, wenn das Dokument ein Laborbefund mit Messwerten ist." },
    measured_on: { type: ["string", "null"], description: "Datum der Probenentnahme bzw. des Befunds im Format YYYY-MM-DD, sonst null." },
    lab_name: { type: ["string", "null"], description: "Name des Labors oder der Praxis (keine Personennamen), sonst null." },
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["marker", "value", "value_text", "unit", "ref_low", "ref_high", "ref_text"],
        properties: {
          marker: { type: "string", description: "Bezeichnung des Messwerts wie im Befund, z. B. Ferritin." },
          value: { type: ["number", "null"], description: "Zahlenwert (Dezimalpunkt), wenn der Wert eine Zahl ist." },
          value_text: { type: ["string", "null"], description: "Wert als Text, wenn er keine reine Zahl ist (z. B. <0,5, negativ, +)." },
          unit: { type: ["string", "null"] },
          ref_low: { type: ["number", "null"], description: "Untere Grenze des Referenzbereichs, wenn als Zahl angegeben." },
          ref_high: { type: ["number", "null"], description: "Obere Grenze des Referenzbereichs, wenn als Zahl angegeben." },
          ref_text: { type: ["string", "null"], description: "Referenzbereich als Text, wenn er nicht in zwei Zahlen passt (z. B. <5,0 oder negativ)." },
        },
      },
    },
  },
} as const;

const num = z.number().finite().nullable();
const str = (max: number) => z.string().nullable().transform((v) => {
  const t = v?.replace(/\s+/g, " ").trim() ?? "";
  return t ? t.slice(0, max) : null;
});

export const labOutputSchema = z.object({
  is_lab_report: z.boolean(),
  measured_on: z.string().nullable(),
  lab_name: str(120),
  results: z.array(z.object({
    marker: z.string(), value: num, value_text: str(80), unit: str(20), ref_low: num, ref_high: num, ref_text: str(80),
  })),
});
export type LabAiOutput = z.infer<typeof labOutputSchema>;

export interface LabDraftRow {
  marker: string; value: number | null; value_text: string | null; unit: string | null;
  ref_low: number | null; ref_high: number | null; ref_text: string | null;
}
export interface LabDraft { isLabReport: boolean; measuredOn: string | null; labName: string | null; rows: LabDraftRow[] }

const LANG = { de: "Deutsch", en: "English", tr: "Türkçe" } as const;

export function labSystemPrompt(locale: "de" | "en" | "tr") {
  return [
    "Du liest Laborbefunde aus und überträgst die Messwerte in eine Tabelle. Du bist kein Arzt und bewertest nichts.",
    "Regeln:",
    "- Übernimm nur, was im Dokument steht: Bezeichnung des Messwerts, Wert, Einheit, Referenzbereich. Nichts erfinden, nichts umrechnen, nichts ergänzen.",
    "- Keine Bewertung, Diagnose, Erklärung, Empfehlung oder Einordnung (auch keine Hinweise wie „erhöht“ oder „auffällig“).",
    "- Zahlen mit Dezimalpunkt ausgeben (4,2 → 4.2). Werte mit Zeichen wie <, >, + oder Wörtern (z. B. „negativ“) als value_text, value dann null.",
    "- Referenzbereich „3,5 – 5,0“ → ref_low 3.5, ref_high 5.0. Einseitige oder textliche Bereiche (z. B. „< 5“) als ref_text.",
    "- Bezeichnungen der Messwerte so übernehmen, wie sie im Befund stehen (höchstens 80 Zeichen). Abkürzungen nicht auflösen.",
    "- Gibt es denselben Messwert mehrfach (z. B. Verlauf mit mehreren Daten), nur den Wert des aktuellsten Befunddatums übernehmen.",
    "- measured_on: Datum der Probenentnahme (oder sonst des Befunds) als YYYY-MM-DD. Niemals ein Geburtsdatum verwenden.",
    "- lab_name: Name des Labors/der Praxis, nie der Name einer Person. Platzhalter wie [PERSON_1] niemals ausgeben.",
    "- Keine Namen, Adressen, Geburtsdaten oder Kennnummern von Personen ausgeben.",
    "- Ist das Dokument kein Laborbefund, is_lab_report = false und results leer.",
    `- Sprache der Bezeichnungen: wie im Dokument (Oberfläche der Person: ${LANG[locale]}).`,
  ].join("\n");
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const PLACEHOLDER = /\[(EMAIL|URL|ID|PHONE|PERSON|GEBURTSDATUM)_?\d*\]/;

/** Ausgabe bereinigen: Datum plausibilisieren, leere/fehlerhafte Zeilen verwerfen, Referenzbereich ordnen, Platzhalter entfernen. */
export function normalizeLabOutput(out: LabAiOutput, today: string): LabDraft {
  const measuredOn = out.measured_on && ISO.test(out.measured_on) && out.measured_on >= "1900-01-01" && out.measured_on <= today && !Number.isNaN(Date.parse(out.measured_on))
    ? out.measured_on : null;
  const rows: LabDraftRow[] = [];
  const seen = new Set<string>();
  for (const r of out.results) {
    const marker = r.marker.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!marker || PLACEHOLDER.test(marker)) continue;
    const valueText = r.value_text && !PLACEHOLDER.test(r.value_text) ? r.value_text : null;
    const value = r.value != null && Math.abs(r.value) <= 1e9 ? r.value : null;
    if (value == null && !valueText) continue;
    let refLow = r.ref_low != null && Math.abs(r.ref_low) <= 1e9 ? r.ref_low : null;
    let refHigh = r.ref_high != null && Math.abs(r.ref_high) <= 1e9 ? r.ref_high : null;
    if (refLow != null && refHigh != null && refLow > refHigh) [refLow, refHigh] = [refHigh, refLow];
    const key = marker.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ marker, value, value_text: value == null ? valueText : null, unit: r.unit, ref_low: refLow, ref_high: refHigh, ref_text: r.ref_text });
    if (rows.length >= LAB_MAX_ROWS) break;
  }
  const labName = out.lab_name && !PLACEHOLDER.test(out.lab_name) ? out.lab_name : null;
  return { isLabReport: out.is_lab_report && rows.length > 0, measuredOn, labName, rows };
}

/**
 * Geburtsdaten in Befundtexten ersetzen (z. B. „geb. 01.02.1990“, „Geburtsdatum: 1990-02-01“), bevor der Text übertragen wird.
 * Probenentnahme- und Befunddaten bleiben erhalten.
 */
export function maskBirthDates(text: string) {
  return text.replace(/\b(geb(?:\.|oren)?(?:\s*am)?|geburtsdatum|geb\.-?datum|date of birth|dob|d\.o\.b\.|doğum tarihi)\s*[:.]?\s*(\d{1,4}[./-]\d{1,2}[./-]\d{2,4})/gi,
    (_m, label: string) => `${label} [GEBURTSDATUM]`);
}

/** Text aus PDF genügt, wenn genug Zeichen mit Ziffern vorhanden sind; sonst ist es vermutlich ein Scan. */
export function pdfTextUsable(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length >= 80 && /\d/.test(t);
}

export const LAB_TEXT_MAX = 60_000;

// --- Eingabe im Prüfschritt (ein Feld für Wert, ein Feld für Referenzbereich) ------------------------------------

const NUM = /^[-+]?\d{1,9}(?:[.,]\d{1,6})?$/;
const toNum = (s: string) => Number(s.replace(",", "."));

/** Zahl → Anzeige mit Komma bzw. Punkt je Sprache. */
export function formatNum(n: number, locale: string) {
  return locale === "en" ? String(n) : String(n).replace(".", ",");
}

/** „4,2“ → Zahl; „<0,5“, „negativ“ → Text. */
export function parseLabValue(raw: string): { value: number | null; value_text: string | null } {
  const s = raw.trim();
  if (!s) return { value: null, value_text: null };
  if (NUM.test(s)) return { value: toNum(s), value_text: null };
  return { value: null, value_text: s.slice(0, 80) };
}

/** „3,5 – 5,0“ → von/bis; „< 5“ oder „negativ“ → Text. */
export function parseLabRange(raw: string): { ref_low: number | null; ref_high: number | null; ref_text: string | null } {
  const s = raw.trim();
  if (!s) return { ref_low: null, ref_high: null, ref_text: null };
  const m = s.match(/^([-+]?\d{1,9}(?:[.,]\d{1,6})?)\s*(?:-|–|—|bis|to|\.\.\.?)\s*(\d{1,9}(?:[.,]\d{1,6})?)$/i);
  if (m) {
    const [a, b] = [toNum(m[1]), toNum(m[2])];
    return a <= b ? { ref_low: a, ref_high: b, ref_text: null } : { ref_low: null, ref_high: null, ref_text: s.slice(0, 80) };
  }
  return { ref_low: null, ref_high: null, ref_text: s.slice(0, 80) };
}

export function formatLabRange(r: { ref_low: number | null; ref_high: number | null; ref_text: string | null }, locale: string) {
  if (r.ref_low != null && r.ref_high != null) return `${formatNum(r.ref_low, locale)} – ${formatNum(r.ref_high, locale)}`;
  if (r.ref_text) return r.ref_text;
  if (r.ref_low != null) return `≥ ${formatNum(r.ref_low, locale)}`;
  if (r.ref_high != null) return `≤ ${formatNum(r.ref_high, locale)}`;
  return "";
}
