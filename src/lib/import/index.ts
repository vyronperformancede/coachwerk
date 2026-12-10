import { parseCsv } from "@/lib/csv";
import { readXlsx } from "./xlsx";

/**
 * Import-Assistent (§7): Datei lesen (CSV, Excel, JSON), Spalten zuordnen, Zeilen prüfen.
 * Nur dokumentierte, vom Nutzer selbst exportierte Dateien – keine Abfragen fremder Plattformen.
 */
export const IMPORT_ENTITIES = ["clients", "exercises", "measurements"] as const;
export type ImportEntity = (typeof IMPORT_ENTITIES)[number];
export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type FieldType = "text" | "email" | "date" | "number" | "list" | "enum";
export interface FieldDef { key: string; type: FieldType; required?: boolean; max?: number; synonyms: string[]; values?: readonly string[] }

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "full_body", "mobility", "cardio", "rehab_general"] as const;
export const EQUIPMENT = ["barbell", "dumbbell", "cable", "machine", "bodyweight", "kettlebell", "band", "smith_machine", "trx", "other"] as const;
export const MEASURE_METRICS = ["weight", "body_fat", "height", "chest", "waist", "hip", "arm", "thigh", "calf", "sleep_hours", "steps"] as const;

export const IMPORT_FIELDS: Record<ImportEntity, FieldDef[]> = {
  clients: [
    { key: "first_name", type: "text", required: true, max: 80, synonyms: ["first name", "firstname", "first_name", "vorname", "given name"] },
    { key: "last_name", type: "text", max: 80, synonyms: ["last name", "lastname", "last_name", "nachname", "surname", "family name"] },
    { key: "full_name", type: "text", max: 160, synonyms: ["name", "full name", "client", "client name", "kunde", "kundenname"] },
    { key: "email", type: "email", synonyms: ["email", "e-mail", "email address", "mail", "e-mail-adresse"] },
    { key: "phone", type: "text", max: 40, synonyms: ["phone", "telefon", "mobile", "handy", "phone number", "telefonnummer"] },
    { key: "coaching_start", type: "date", synonyms: ["start", "start date", "coaching start", "startdatum", "beginn"] },
    { key: "coaching_end", type: "date", synonyms: ["end", "end date", "coaching end", "enddatum", "ende"] },
    { key: "tags", type: "list", synonyms: ["tags", "labels", "schlagworte", "gruppen"] },
  ],
  exercises: [
    { key: "name", type: "text", required: true, max: 120, synonyms: ["name", "exercise", "exercise name", "übung", "uebung", "bezeichnung", "title"] },
    { key: "primary_muscle", type: "enum", values: MUSCLES, synonyms: ["muscle", "primary muscle", "muscle group", "muskel", "muskelgruppe", "zielmuskel"] },
    { key: "equipment", type: "enum", values: EQUIPMENT, synonyms: ["equipment", "gerät", "geraet", "ausrüstung", "ausruestung"] },
    { key: "description", type: "text", max: 4000, synonyms: ["description", "beschreibung", "notes", "notizen"] },
    { key: "instructions", type: "list", synonyms: ["instructions", "anleitung", "ausführung", "ausfuehrung", "steps"] },
    { key: "tags", type: "list", synonyms: ["tags", "labels", "kategorie", "category"] },
  ],
  measurements: [
    { key: "client_email", type: "email", synonyms: ["email", "e-mail", "client email", "kunde e-mail", "kunden-e-mail"] },
    { key: "client_name", type: "text", max: 160, synonyms: ["client", "name", "client name", "kunde", "kundenname"] },
    { key: "date", type: "date", required: true, synonyms: ["date", "datum", "measured on", "messdatum", "day", "tag"] },
    ...MEASURE_METRICS.map((m) => ({ key: m, type: "number" as const, synonyms: METRIC_SYNONYMS(m) })),
  ],
};

function METRIC_SYNONYMS(m: (typeof MEASURE_METRICS)[number]): string[] {
  const map: Record<string, string[]> = {
    weight: ["weight", "gewicht", "körpergewicht", "koerpergewicht", "body weight", "weight (kg)", "gewicht (kg)"],
    body_fat: ["body fat", "bodyfat", "körperfett", "koerperfett", "kfa", "body fat %", "körperfett %"],
    height: ["height", "größe", "groesse", "körpergröße", "height (cm)"],
    chest: ["chest", "brust", "brustumfang"], waist: ["waist", "taille", "bauch", "bauchumfang", "taillenumfang"],
    hip: ["hip", "hips", "hüfte", "huefte", "hüftumfang"], arm: ["arm", "arms", "oberarm", "bicep", "biceps"],
    thigh: ["thigh", "oberschenkel", "legs"], calf: ["calf", "wade", "waden"],
    sleep_hours: ["sleep", "schlaf", "sleep hours", "schlafstunden"], steps: ["steps", "schritte"],
  };
  return map[m] ?? [m];
}

const MUSCLE_SYN: Record<string, (typeof MUSCLES)[number]> = {
  brust: "chest", chest: "chest", pecs: "chest", rücken: "back", ruecken: "back", back: "back", lats: "back", latissimus: "back",
  schultern: "shoulders", schulter: "shoulders", shoulders: "shoulders", delts: "shoulders", bizeps: "biceps", biceps: "biceps",
  trizeps: "triceps", triceps: "triceps", unterarme: "forearms", forearms: "forearms", beine: "quadriceps", quads: "quadriceps",
  quadriceps: "quadriceps", oberschenkel: "quadriceps", beinbeuger: "hamstrings", hamstrings: "hamstrings", gesäß: "glutes", gesaess: "glutes",
  po: "glutes", glutes: "glutes", waden: "calves", calves: "calves", bauch: "abs", abs: "abs", core: "abs", ganzkörper: "full_body",
  ganzkoerper: "full_body", "full body": "full_body", mobilität: "mobility", mobility: "mobility", cardio: "cardio", ausdauer: "cardio",
};
const EQUIP_SYN: Record<string, (typeof EQUIPMENT)[number]> = {
  langhantel: "barbell", barbell: "barbell", kurzhantel: "dumbbell", kurzhanteln: "dumbbell", dumbbell: "dumbbell", dumbbells: "dumbbell",
  kabel: "cable", kabelzug: "cable", cable: "cable", maschine: "machine", machine: "machine", gerät: "machine", körpergewicht: "bodyweight",
  koerpergewicht: "bodyweight", bodyweight: "bodyweight", "body weight": "bodyweight", kettlebell: "kettlebell", band: "band", bands: "band",
  widerstandsband: "band", "smith machine": "smith_machine", multipresse: "smith_machine", trx: "trx", sonstiges: "other", other: "other", none: "bodyweight",
};

const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();

export interface ParsedFile { format: "csv" | "xlsx" | "json"; headers: string[]; rows: string[][] }

/** Datei anhand Endung/Inhalt lesen. Fehler werden als Schlüssel zurückgegeben. */
export function parseImportFile(name: string, bytes: Uint8Array): ParsedFile | { error: string } {
  if (bytes.length === 0) return { error: "import.errors.empty" };
  if (bytes.length > MAX_IMPORT_BYTES) return { error: "import.errors.tooLarge" };
  const lower = name.toLowerCase();
  let format: ParsedFile["format"];
  let table: string[][];
  try {
    if (lower.endsWith(".xlsx") || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      format = "xlsx";
      table = readXlsx(bytes);
    } else {
      const text = new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
      if (lower.endsWith(".json") || /^\s*[[{]/.test(text)) {
        format = "json";
        table = jsonToTable(JSON.parse(text));
      } else {
        format = "csv";
        table = parseCsv(text);
      }
    }
  } catch {
    return { error: "import.errors.unreadable" };
  }
  if (table.length < 2) return { error: "import.errors.noRows" };
  const headers = table[0].map((h, i) => (h ?? "").trim() || `Spalte ${i + 1}`);
  const rows = table.slice(1).map((r) => headers.map((_, i) => (r[i] ?? "").toString()));
  if (rows.length > MAX_IMPORT_ROWS) return { error: "import.errors.tooManyRows" };
  return { format, headers, rows };
}

/** JSON: Array von Objekten oder Objekt mit erstem Array-Feld (z. B. { "clients": [...] }). Verschachtelte Werte werden als Text übernommen. */
export function jsonToTable(data: unknown): string[][] {
  let list: unknown = data;
  if (list && !Array.isArray(list) && typeof list === "object") list = Object.values(list as Record<string, unknown>).find(Array.isArray);
  if (!Array.isArray(list)) throw new Error("json_shape");
  const objects = list.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object" && !Array.isArray(x));
  const headers: string[] = [];
  for (const o of objects) for (const k of Object.keys(o)) if (!headers.includes(k) && headers.length < 200) headers.push(k);
  const cell = (v: unknown) => v == null ? "" : Array.isArray(v) ? v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  return [headers, ...objects.map((o) => headers.map((h) => cell(o[h])))];
}

/** Automatische Zuordnung: Spaltenname ↔ Synonyme (de/en). Jede Spalte höchstens einmal. */
export function guessMapping(entity: ImportEntity, headers: string[]): Record<string, number | null> {
  const used = new Set<number>();
  const out: Record<string, number | null> = {};
  for (const f of IMPORT_FIELDS[entity]) {
    const idx = headers.findIndex((h, i) => !used.has(i) && (f.synonyms.some((s) => norm(s) === norm(h)) || norm(h) === norm(f.key)));
    out[f.key] = idx >= 0 ? idx : null;
    if (idx >= 0) used.add(idx);
  }
  return out;
}

/** Datum: ISO, TT.MM.JJJJ, Excel-Seriennummer. Amerikanische Schreibweise wird bewusst nicht geraten. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  let mt = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  if (mt) [y, m, d] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  else if ((mt = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) [d, m, y] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  else if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial < 1 || serial > 80000) return null;
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10);
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 1900 || y > 2100) return null;
  return dt.toISOString().slice(0, 10);
}

/** Zahl: Punkt oder Komma als Dezimaltrenner, Tausenderpunkte, Einheiten am Ende werden entfernt („82,5 kg“). */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s*(kg|cm|%|h|lbs?|in)$/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export interface RowResult { row: number; values: Record<string, unknown> | null; errors: string[] }

/** Eine Zeile anhand der Zuordnung prüfen und normalisieren. */
export function validateRow(entity: ImportEntity, mapping: Record<string, number | null>, cells: string[], rowNo: number): RowResult {
  const errors: string[] = [];
  const values: Record<string, unknown> = {};
  for (const f of IMPORT_FIELDS[entity]) {
    const idx = mapping[f.key];
    const raw = idx == null ? "" : (cells[idx] ?? "").trim();
    if (!raw) continue;
    switch (f.type) {
      case "text": values[f.key] = raw.slice(0, f.max ?? 500); if (f.max && raw.length > f.max) errors.push(`${f.key}:tooLong`); break;
      case "email": if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) && raw.length <= 254) values[f.key] = raw.toLowerCase(); else errors.push(`${f.key}:invalid`); break;
      case "date": { const d = parseDate(raw); if (d) values[f.key] = d; else errors.push(`${f.key}:invalid`); break; }
      case "number": { const n = parseNumber(raw); if (n !== null && n >= 0 && n < 1_000_000) values[f.key] = n; else errors.push(`${f.key}:invalid`); break; }
      case "list": values[f.key] = raw.split(/[,;|\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 20); break;
      case "enum": {
        const n = norm(raw);
        const hit = (f.values as readonly string[] | undefined)?.find((v) => v === n.replace(/ /g, "_"))
          ?? (f.key === "primary_muscle" ? MUSCLE_SYN[n] : EQUIP_SYN[n]);
        if (hit) values[f.key] = hit; else errors.push(`${f.key}:unknown`);
        break;
      }
    }
  }
  // Entitätsspezifische Regeln
  if (entity === "clients") {
    if (!values.first_name && typeof values.full_name === "string") {
      const parts = (values.full_name as string).split(/\s+/);
      values.first_name = parts.shift();
      if (!values.last_name) values.last_name = parts.join(" ");
    }
    delete values.full_name;
    if (!values.first_name) errors.push("first_name:required");
    if (values.coaching_start && values.coaching_end && (values.coaching_end as string) < (values.coaching_start as string)) errors.push("coaching_end:beforeStart");
  }
  if (entity === "exercises") {
    if (!values.name || (values.name as string).length < 2) errors.push("name:required");
    values.primary_muscle ??= "full_body";
    values.equipment ??= "other";
  }
  if (entity === "measurements") {
    if (!values.date) errors.push("date:required");
    if (!values.client_email && !values.client_name) errors.push("client:required");
    if (!MEASURE_METRICS.some((m) => values[m] !== undefined)) errors.push("values:none");
    if (typeof values.body_fat === "number" && values.body_fat > 100) errors.push("body_fat:invalid");
  }
  return { row: rowNo, values: errors.length ? null : values, errors };
}
