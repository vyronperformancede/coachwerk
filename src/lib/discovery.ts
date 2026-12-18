/* -------------------------------------------------------------------------
 * N20 Funktions-Entdecker: Funktionen des eigenen Tarifs, die noch nie genutzt wurden,
 * mit einem Satz Nutzen (Texte aus marketing.featuresSelf / marketing.features).
 * ----------------------------------------------------------------------- */

export type DiscoveryAudience = "client" | "coach";

export interface DiscoveryItem {
  /** Schlüssel in marketing.featuresSelf (client) bzw. marketing.features (coach) */
  key: string;
  href: string;
  /** Tariffunktion, ohne die der Tipp nicht erscheint */
  feature?: string;
  /** Nur in Selbst-Tracker-Konten bzw. nur bei Coach-Kunden */
  only?: "personal" | "coached";
  /** Nur Teammitglieder mit diesem Recht (coach) */
  permission?: string;
  /** Globaler Schalter (feature_flags), der an sein muss */
  flag?: string;
}

export const CLIENT_DISCOVERIES: DiscoveryItem[] = [
  { key: "dailyCheck", href: "/kunde" },
  { key: "photos", href: "/kunde/fortschritt" },
  { key: "mealPhotos", href: "/kunde/ernaehrung", feature: "nutrition" },
  { key: "shopping", href: "/kunde/ernaehrung/einkaufsliste", feature: "nutrition" },
  { key: "nutritionGoals", href: "/kunde/ernaehrung/fasten", feature: "nutrition" },
  { key: "habits", href: "/kunde/gewohnheiten" },
  { key: "circuits", href: "/kunde/training" },
  { key: "running", href: "/kunde/laufen" },
  { key: "recovery", href: "/kunde/erholung", flag: "module.recovery" },
];

export const COACH_DISCOVERIES: DiscoveryItem[] = [
  { key: "checkins", href: "/app/check-ins", permission: "checkins.manage" },
  { key: "communication", href: "/app/nachrichten", permission: "messages.use" },
  { key: "challenges", href: "/app/challenges" },
  { key: "leadQuiz", href: "/app/website", feature: "crm", permission: "organization.manage" },
  { key: "socialPost", href: "/app/kunden", permission: "clients.manage" },
  { key: "substitution", href: "/app/vertretung", feature: "team" },
];

export const DISCOVERY_DISMISSED_KEY = "cw-discovery-dismissed";
export const DISCOVERY_FLAG_OFF = "module.discovery";

/**
 * Welche Tipps gezeigt werden: im Tarif enthalten, erlaubt, noch nie genutzt, nicht weggeklickt.
 * `day` rotiert den Start, damit nicht immer derselbe Tipp oben steht.
 */
export function pickDiscoveries(
  items: DiscoveryItem[],
  ctx: { features: Set<string>; flags: Set<string>; personal: boolean; permissions?: Set<string>; used: Set<string>; dismissed: string[]; day: number },
): DiscoveryItem[] {
  const open = items.filter((i) =>
    (!i.feature || ctx.features.has(i.feature))
    && (!i.flag || ctx.flags.has(i.flag))
    && (!i.only || (i.only === "personal") === ctx.personal)
    && (!i.permission || !ctx.permissions || ctx.permissions.has(i.permission))
    && !ctx.used.has(i.key) && !ctx.dismissed.includes(i.key));
  if (!open.length) return [];
  const start = ((ctx.day % open.length) + open.length) % open.length;
  return [...open.slice(start), ...open.slice(0, start)];
}
