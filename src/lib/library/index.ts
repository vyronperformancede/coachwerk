/** Reine Hilfsfunktionen der Dokumentenbibliothek (getestet in library.test.ts). */

export const TAG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,29}$/u;

/** "Schlaf, Regeneration ,  schlaf" → ["schlaf", "regeneration"] (klein, eindeutig, max. 20). Ungültige Tags → null. */
export function parseTags(raw: string): string[] | null {
  const tags = raw.split(",").map((t) => t.trim().toLocaleLowerCase("de").replace(/\s+/g, " ")).filter(Boolean);
  if (tags.some((t) => !TAG_PATTERN.test(t))) return null;
  const unique = [...new Set(tags)];
  return unique.length <= 20 ? unique : null;
}

/** Nur https-Links; Benutzer/Passwort im Link nicht erlaubt. */
export function normalizeHttpsUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
    const out = u.toString();
    return out.length <= 500 && !/\s/.test(out) ? out : null;
  } catch {
    return null;
  }
}
