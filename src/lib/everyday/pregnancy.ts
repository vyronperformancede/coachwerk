/**
 * Schwangerschafts-Modus: Schwangerschaftswoche aus dem Geburtstermin (40 + 0 = Termin, 280 Tage nach Beginn der
 * letzten Periode), Trimester und allgemeine Hinweise. Keine medizinische Bewertung.
 */
export type Trimester = 1 | 2 | 3;

export interface PregnancyStatus {
  /** vollendete Wochen (SSW = weeks + 1) */
  weeks: number;
  days: number;
  trimester: Trimester;
  daysToDue: number;
  /** Mehrbedarf laut DGE: 2. Trimester +250 kcal, 3. Trimester +500 kcal */
  extraKcal: number;
  /** Ab der 16. Woche längeres Liegen auf dem Rücken meiden */
  avoidSupine: boolean;
  /** Termin liegt mehr als 2 Wochen zurück */
  over: boolean;
}

const DAY = 86_400_000;
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);

export function pregnancyStatus(dueDate: string, today: string): PregnancyStatus | null {
  const sinceStart = Math.round((at(today) - (at(dueDate) - 280 * DAY)) / DAY);
  if (!Number.isFinite(sinceStart) || sinceStart < 0) return null;
  const weeks = Math.floor(sinceStart / 7);
  const trimester: Trimester = weeks < 13 ? 1 : weeks < 27 ? 2 : 3;
  return {
    weeks, days: sinceStart % 7, trimester,
    daysToDue: Math.round((at(dueDate) - at(today)) / DAY),
    extraKcal: trimester === 1 ? 0 : trimester === 2 ? 250 : 500,
    avoidSupine: weeks >= 16,
    over: sinceStart > 294,
  };
}

/** Erlaubter Bereich für den Geburtstermin bei der Eingabe: heute bis 42 Wochen voraus (und bis 2 Wochen zurück). */
export function dueDateValid(dueDate: string, today: string): boolean {
  const d = (at(dueDate) - at(today)) / DAY;
  return Number.isFinite(d) && d >= -14 && d <= 294;
}

/** Hinweis-Schlüssel je Trimester (Texte unter everyday.pregnancy.tips.*). */
export const PREGNANCY_TIPS: Record<Trimester, readonly string[]> = {
  1: ["talkTest", "noOverheat", "keepMoving", "noContact"],
  2: ["talkTest", "noSupine", "noContact", "pelvicFloor", "balance"],
  3: ["talkTest", "noSupine", "lighter", "pelvicFloor", "balance"],
};

export const WARNING_SIGNS = ["bleeding", "fluid", "contractions", "dizzy", "chest", "breath", "calf", "headache", "movement"] as const;
