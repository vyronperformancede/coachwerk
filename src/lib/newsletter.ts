/** Reine Hilfsfunktionen für den Monats-Newsletter (testbar ohne Server). */

/** Erste Ausgabe: Neuerungen im Dezember 2026 (Versand am 1. Januar 2027). Ältere Monate nie nachträglich. */
export const NEWSLETTER_FIRST_MONTH = "2026-12";
export const NEWSLETTER_MAX_TITLES = 15;

/** Berliner Kalenderdatum und Stunde zu einem Zeitpunkt. */
function berlinParts(now: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour) };
}

/**
 * Monat (YYYY-MM), dessen Neuerungen jetzt verschickt werden dürfen: ab dem 1. um 9 Uhr (Berlin) der Vormonat,
 * mit Nachholfenster bis zum 7. (falls der Job ausfiel). Sonst null.
 */
export function newsletterMonth(now: Date): string | null {
  const { year, month, day, hour } = berlinParts(now);
  if (day > 7 || (day === 1 && hour < 9)) return null;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return `${prevYear}-${String(prevMonth).padStart(2, "0")}`;
}

/** Nächster Versandtermin (1. des Folgemonats) als YYYY-MM-DD und der Monat, um den es geht. */
export function nextNewsletter(now: Date) {
  const { year, month } = berlinParts(now);
  const ny = month === 12 ? year + 1 : year;
  const nm = month === 12 ? 1 : month + 1;
  return { month: `${year}-${String(month).padStart(2, "0")}`, sendDate: `${ny}-${String(nm).padStart(2, "0")}-01` };
}

/** Titel ohne Dubletten, höchstens NEWSLETTER_MAX_TITLES; Rest als Zahl. */
export function newsletterTitles(titles: string[]) {
  const unique = Array.from(new Set(titles.map((t) => t.trim()).filter(Boolean)));
  return { shown: unique.slice(0, NEWSLETTER_MAX_TITLES), more: Math.max(0, unique.length - NEWSLETTER_MAX_TITLES) };
}
