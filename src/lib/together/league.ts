/** Wochen-Liga: Stufen, Punkte und Zonen (wie public.process_leagues in der Datenbank). */
export const LEAGUE_TIERS = ["bronze", "silver", "gold", "platinum", "diamond"] as const;
export type LeagueTier = (typeof LEAGUE_TIERS)[number];

/** Punkte je Aktion (für die Erklärung in der App; die Datenbank rechnet identisch). */
export const LEAGUE_POINTS = { workout: 20, activity: 10, nutritionDay: 5, habit: 2, checkin: 15 } as const;

export const LEAGUE_GROUP_SIZE = 30;
export const LEAGUE_UP = 3;
export const LEAGUE_DOWN = 3;

export function tierKey(tier: number): LeagueTier {
  return LEAGUE_TIERS[Math.min(Math.max(Math.round(tier), 1), 5) - 1];
}

/** Zone eines Platzes nach dem aktuellen Stand: Aufstieg, Abstieg oder gehalten. */
export function leagueZone(rank: number, total: number, tier: number, points: number): "up" | "stay" | "down" {
  if (tier < 5 && points > 0 && rank <= LEAGUE_UP) return "up";
  if (tier > 1 && (points === 0 || (total >= 6 && rank > total - LEAGUE_DOWN))) return "down";
  return "stay";
}

export function nicknameValid(raw: string): boolean {
  const s = raw.trim();
  return s.length >= 2 && s.length <= 24 && !/[<>]/.test(s);
}

/** Tage bis zur Wertung am Montag 00:00 (Europe/Berlin); weekStart = Montag der laufenden Woche (YYYY-MM-DD). */
export function daysLeft(weekStart: string, today: string): number {
  const end = Date.UTC(+weekStart.slice(0, 4), +weekStart.slice(5, 7) - 1, +weekStart.slice(8, 10)) + 7 * 86_400_000;
  const now = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  return Math.max(0, Math.round((end - now) / 86_400_000));
}
