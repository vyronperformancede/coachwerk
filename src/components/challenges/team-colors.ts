import type { TeamColor } from "@/lib/challenges";

/** Feste Farbpunkte je Teamfarbe (Tailwind-Klassen müssen statisch im Code stehen). */
export const TEAM_DOT: Record<TeamColor, string> = {
  gold: "bg-gold", blue: "bg-sky-500", green: "bg-emerald-500", red: "bg-rose-500",
  purple: "bg-violet-500", orange: "bg-orange-500", teal: "bg-teal-500", pink: "bg-pink-500",
};
export const teamDot = (c: string | null | undefined) => TEAM_DOT[(c ?? "gold") as TeamColor] ?? TEAM_DOT.gold;
