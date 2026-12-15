/** Globale Suche: gemeinsame Typen für API und Oberfläche. */
export const SEARCH_GROUPS = ["clients", "leads", "programs", "exercises", "nutritionPlans", "recipes", "messages"] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export interface SearchHit {
  group: SearchGroup;
  id: string;
  title: string;
  /** kurzer Zusatz (E-Mail, „Vorlage“-Kennzeichen als Schlüssel, Nachrichtendatum als ISO) */
  subtitle?: string | null;
  /** Übersetzungsschlüssel für ein Kennzeichen (z. B. Vorlage/Kundenplan) */
  badge?: "template" | "clientPlan" | null;
  /** ISO-Zeitpunkt (Nachrichten) */
  at?: string | null;
  href: string;
  avatar?: string | null;
}

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 80;

/**
 * Suchbegriffe für PostgREST-Filter: Zeichen mit Sonderbedeutung in `or()`/ILIKE entfernen,
 * höchstens 3 Wörter (alle müssen passen).
 */
export function searchTerms(q: string): string[] {
  return q.slice(0, SEARCH_MAX).replace(/[%_,()\\*"':.]/g, " ").split(/\s+/).map((s) => s.trim()).filter((s) => s.length > 0).slice(0, 3);
}
