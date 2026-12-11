export const locales = ["de", "en", "tr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "de";
export const LOCALE_COOKIE = "cw_locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** BCP-47-Tag für Intl-Formatierung (Datum, Zahl, Währung). */
export const intlTag = (l: Locale | string): string => (l === "de" ? "de-DE" : l === "tr" ? "tr-TR" : "en-GB");

/** Open-Graph-Locale (z. B. für Social-Vorschauen). */
export const ogLocale = (l: Locale): string => (l === "de" ? "de_DE" : l === "tr" ? "tr_TR" : "en_GB");

/**
 * Sprache für zweisprachig gepflegte Inhalte aus der Datenbank (z. B. Übungsnamen name_de/name_en,
 * Rechtebeschreibungen). Für Türkisch gibt es dort keine eigene Spalte – Englisch ist die bessere
 * Rückfallsprache (international gebräuchliche Übungsnamen).
 */
export const contentLocale = (l: Locale): "de" | "en" => (l === "de" ? "de" : "en");

/** Locale aus Freitext (z. B. Profilspalte) sicher auflösen. */
export const toLocale = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);

/** Accept-Language-Header auf eine unterstützte Sprache abbilden (erste passende Präferenz). */
export function localeFromAcceptLanguage(header: string): Locale {
  for (const part of header.toLowerCase().split(",")) {
    const code = part.trim().split(";")[0].split("-")[0];
    if (isLocale(code)) return code;
  }
  return defaultLocale;
}
