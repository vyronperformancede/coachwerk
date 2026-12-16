/**
 * Challenges (§11): nur Aktivitätskennzahlen. Wettbewerbe um Gewichtsverlust, Kalorienrestriktion, Fasten,
 * Medikamente, Supplemente oder ähnlich riskantes Verhalten werden abgelehnt – zusätzlich zur festen Kennzahlliste
 * in der Datenbank prüft eine Wortliste Titel, Beschreibung und eigene Einheit.
 */
export const CHALLENGE_METRICS = [
  "steps", "workouts", "running_km", "distance_km", "active_days", "streak_days", "activity_minutes", "habit_checks", "checkins", "custom",
] as const;
export type ChallengeMetric = (typeof CHALLENGE_METRICS)[number];
export const LEADERBOARD_MODES = ["off", "anonymous", "names"] as const;

/** Teams: aus, Teilnehmende wählen selbst, Team (Coach) teilt zu. */
export const TEAM_MODES = ["off", "choose", "coach"] as const;
export type TeamMode = (typeof TEAM_MODES)[number];
/** Teamwertung: Durchschnitt pro Mitglied (fair bei ungleich großen Teams) oder Summe. */
export const TEAM_SCORINGS = ["avg", "sum"] as const;
export const TEAM_COLORS = ["gold", "blue", "green", "red", "purple", "orange", "teal", "pink"] as const;
export type TeamColor = (typeof TEAM_COLORS)[number];
export const MAX_TEAMS = 12;

/** Kennzahlen mit Nachkommastellen in der Anzeige. */
export const metricDecimals = (metric: string) => (metric === "running_km" || metric === "distance_km" ? 1 : 0);

/** Fertige Vorlagen für typische Team-Challenges (Titel/Beschreibung kommen aus den Übersetzungen). */
export const CHALLENGE_PRESETS = [
  { id: "steps100k", metric: "steps", target: 100_000, days: 14, teamMode: "choose" },
  { id: "workouts12", metric: "workouts", target: 12, days: 28, teamMode: "off" },
  { id: "run50", metric: "running_km", target: 50, days: 30, teamMode: "choose" },
  { id: "km100", metric: "distance_km", target: 100, days: 30, teamMode: "coach" },
  { id: "streak21", metric: "streak_days", target: 21, days: 30, teamMode: "off" },
  { id: "active20", metric: "active_days", target: 20, days: 30, teamMode: "choose" },
] as const satisfies readonly { id: string; metric: ChallengeMetric; target: number; days: number; teamMode: TeamMode }[];
export type ChallengePreset = (typeof CHALLENGE_PRESETS)[number];

export function presetById(id: string | null | undefined): ChallengePreset | null {
  return CHALLENGE_PRESETS.find((p) => p.id === id) ?? null;
}

/** ISO-Datum + n Tage (UTC-sicher). */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Teilt Teilnehmende ohne Team gleichmäßig auf (immer ins aktuell kleinste Team, bei Gleichstand das erste).
 * Liefert nur die neuen Zuordnungen client_id → team_id.
 */
export function balanceTeams(teamIds: string[], members: { clientId: string; teamId: string | null }[]): Map<string, string> {
  const out = new Map<string, string>();
  if (!teamIds.length) return out;
  const size = new Map(teamIds.map((id) => [id, 0]));
  for (const m of members) if (m.teamId && size.has(m.teamId)) size.set(m.teamId, size.get(m.teamId)! + 1);
  for (const m of members) {
    if (m.teamId && size.has(m.teamId)) continue;
    let best = teamIds[0];
    for (const id of teamIds) if (size.get(id)! < size.get(best)!) best = id;
    out.set(m.clientId, best);
    size.set(best, size.get(best)! + 1);
  }
  return out;
}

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

/** Nachkommastellen für Teamwerte: Durchschnitte kleiner Zahlen (z. B. 2,5 Trainings) mit einer Stelle, große Werte gerundet. */
export function teamValueDecimals(metric: string, scoring: string, value: number): number {
  const base = metricDecimals(metric);
  return scoring === "avg" && Math.abs(value) < 100 ? Math.max(base, 1) : base;
}
