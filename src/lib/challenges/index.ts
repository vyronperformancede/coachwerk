/**
 * Challenges (§11): nur Aktivitätskennzahlen. Wettbewerbe um Gewichtsverlust, Kalorienrestriktion, Fasten,
 * Medikamente, Supplemente oder ähnlich riskantes Verhalten werden abgelehnt – zusätzlich zur festen Kennzahlliste
 * in der Datenbank prüft eine Wortliste Titel, Beschreibung und eigene Einheit.
 */
export const CHALLENGE_METRICS = ["workouts", "activity_minutes", "steps", "habit_checks", "checkins", "custom"] as const;
export type ChallengeMetric = (typeof CHALLENGE_METRICS)[number];
export const LEADERBOARD_MODES = ["off", "anonymous", "names"] as const;

const RISKY = [
  // Gewicht / Körpermaße
  "abnehm", "gewichtsverlust", "kilo verlier", "kg verlier", "kg runter", "kilos runter", "weight loss", "lose weight", "pounds", "lbs", "körperfett", "body fat", "bmi", "taillenumfang",
  // Kalorien / Restriktion / Fasten
  "kalorien", "kcal", "calorie", "defizit", "deficit", "fasten", "fasting", "crash", "diät", "diet", "hungern", "starv", "detox", "entgift",
  // Medikamente / Substanzen
  "medikament", "medication", "tablette", "pill", "abnehmspritze", "semaglutid", "ozempic", "wegovy", "mounjaro", "tirzepatid", "steroid", "anabol", "peptid", "sarm", "clenbuterol", "diuretik", "entwässer", "abführ", "laxativ", "supplement",
  // Extreme Belastung
  "dehydr", "schwitzanzug", "sauna-anzug", "ohne pause", "bis zum umfallen",
];

const normalize = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** Liefert die gefundenen riskanten Begriffe (leer = unbedenklich nach Wortliste). */
export function riskyTerms(...texts: (string | null | undefined)[]): string[] {
  const hay = normalize(texts.filter(Boolean).join(" "));
  return RISKY.filter((w) => hay.includes(normalize(w)));
}

/** Fortschritt in Prozent (0–100) bei gesetztem Ziel. */
export function progressPct(value: number, target: number | null): number | null {
  if (!target || target <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((value / target) * 100)));
}
