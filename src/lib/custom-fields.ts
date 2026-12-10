export const CUSTOM_FIELD_TYPES = ["text", "number", "date", "boolean", "select"] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

/** Technischer Schlüssel aus der Bezeichnung (a-z, 0-9, _), max. 40 Zeichen, beginnt mit Buchstaben. */
export function customFieldKey(label: string): string {
  const base = label.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 38);
  if (!base) return "feld";
  return /^[a-z]/.test(base) ? base : `f_${base}`.slice(0, 40);
}

/** Formularwert prüfen. null = leer (Wert entfernen). */
export function parseCustomValue(type: string, options: string[], raw: FormDataEntryValue | null): { ok: true; value: string | number | boolean | null } | { ok: false } {
  const v = typeof raw === "string" ? raw.trim() : "";
  if (type === "boolean") return { ok: true, value: v === "on" ? true : null };
  if (v === "") return { ok: true, value: null };
  switch (type) {
    case "text": return v.length <= 500 ? { ok: true, value: v } : { ok: false };
    case "number": { const n = Number(v.replace(",", ".")); return Number.isFinite(n) && Math.abs(n) < 1e9 ? { ok: true, value: n } : { ok: false }; }
    case "date": {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
      return d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? { ok: true, value: v } : { ok: false };
    }
    case "select": return options.includes(v) ? { ok: true, value: v } : { ok: false };
    default: return { ok: false };
  }
}
