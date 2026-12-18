/** Coach-Matching-Quiz: regelbasiertes Ranking der freigegebenen Coaches (läuft im Browser, nichts wird gespeichert). */
export const MATCH_GOALS = ["fatLoss", "muscle", "strength", "endurance", "health", "nutrition", "sport"] as const;
export type MatchGoal = (typeof MATCH_GOALS)[number];
export const MATCH_FORMATS = ["online", "in_person", "any"] as const;
export const MATCH_LANGS = ["de", "en", "tr", "any"] as const;
export const MATCH_BUDGETS = [50, 100, 200, 0] as const; // 0 = egal

export interface MatchAnswers {
  goal: MatchGoal;
  format: (typeof MATCH_FORMATS)[number];
  language: (typeof MATCH_LANGS)[number];
  budget: (typeof MATCH_BUDGETS)[number];
  city?: string;
}

export interface MatchListing {
  organizationId: string; name: string; city: string | null; headline: string | null; bio: string | null;
  focusAreas: string[]; languages: string[]; formats: string[]; locationText: string | null;
  priceFrom?: number | null; ratingAvg?: number | null;
}

export type MatchReason = "goal" | "format" | "language" | "budget" | "city" | "rating";

const GOAL_WORDS: Record<MatchGoal, string[]> = {
  fatLoss: ["abnehm", "fettabbau", "fett", "gewicht", "diät", "diaet", "fat loss", "weight loss", "kilo", "zayıfla", "kilo ver", "yağ"],
  muscle: ["muskel", "aufbau", "hypertroph", "bodybuilding", "masse", "muscle", "build", "kas", "hacim"],
  strength: ["kraft", "powerlifting", "kreuzheben", "kniebeuge", "bankdrücken", "strength", "power", "güç", "kuvvet"],
  endurance: ["ausdauer", "lauf", "marathon", "triathlon", "rad", "hyrox", "running", "endurance", "cardio", "koşu", "dayanıklılık"],
  health: ["gesund", "rücken", "reha", "senior", "mobil", "haltung", "schmerz", "health", "back", "rehab", "mobility", "sağlık", "sırt"],
  nutrition: ["ernähr", "makro", "essen", "nutrition", "diet", "meal", "beslenme", "diyet"],
  sport: ["athlet", "sport", "fußball", "fussball", "kampfsport", "leistung", "performance", "athlete", "sporcu", "performans"],
};

const LANG_WORDS: Record<"de" | "en" | "tr", string[]> = {
  de: ["de", "deutsch", "german", "almanca"],
  en: ["en", "englisch", "english", "ingilizce", "i̇ngilizce"],
  tr: ["tr", "türkisch", "turkish", "türkçe", "turkce", "tuerkisch"],
};

const norm = (s: string | null | undefined) => (s ?? "").toLocaleLowerCase("de");

export interface MatchResult { listing: MatchListing; score: number; reasons: MatchReason[] }

export function scoreCoach(l: MatchListing, a: MatchAnswers): MatchResult {
  const reasons: MatchReason[] = [];
  let score = 0;
  // Ziel (40): Schwerpunkt zählt mehr als Freitext
  const words = GOAL_WORDS[a.goal];
  const focus = l.focusAreas.map(norm).join(" | ");
  const text = `${norm(l.headline)} ${norm(l.bio)}`;
  if (words.some((w) => focus.includes(w))) { score += 40; reasons.push("goal"); }
  else if (words.some((w) => text.includes(w))) { score += 25; reasons.push("goal"); }
  // Format (20)
  if (a.format === "any" || l.formats.includes(a.format) || l.formats.includes("hybrid")) {
    score += 20; if (a.format !== "any") reasons.push("format");
  }
  // Sprache (15)
  const lang = a.language;
  if (lang === "any") score += 15;
  else {
    const langs = l.languages.map(norm);
    if (langs.length === 0) score += 7;
    else if (langs.some((x) => LANG_WORDS[lang].includes(x.trim()))) { score += 15; reasons.push("language"); }
  }
  // Budget (15)
  if (a.budget === 0) score += 15;
  else if (l.priceFrom == null) score += 7;
  else if (l.priceFrom <= a.budget) { score += 15; reasons.push("budget"); }
  else if (l.priceFrom <= a.budget * 1.25) score += 6;
  // Ort (5): nur bei Vor-Ort-Wunsch relevant
  const city = norm(a.city).trim();
  if (a.format !== "in_person") score += 5;
  else if (city && `${norm(l.city)} ${norm(l.locationText)}`.includes(city)) { score += 5; reasons.push("city"); }
  // Bewertungen (5)
  if (l.ratingAvg != null) { score += Math.round((l.ratingAvg / 5) * 5); if (l.ratingAvg >= 4.5) reasons.push("rating"); }
  else score += 2;
  return { listing: l, score: Math.min(100, score), reasons };
}

export function rankCoaches(list: MatchListing[], a: MatchAnswers): MatchResult[] {
  return list.map((l) => scoreCoach(l, a)).sort((x, y) => y.score - x.score || x.listing.name.localeCompare(y.listing.name));
}
