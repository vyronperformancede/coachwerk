/**
 * Ratgeber (/ratgeber): Fachartikel für die Google-Suche. Aufbau unabhängig von der Sprache, Texte je Sprache in
 * `de.ts`, `en.ts`, `tr.ts` (gleiche Schlüssel, per Unit-Test geprüft). Die Adresse ist in allen Sprachen gleich.
 * Links im Text: `[Linktext](/pfad)` – nur interne Pfade.
 */
export const guideSlugsFirst = ["online-coaching-starten", "coaching-software-auswaehlen", "kalorienbedarf-berechnen", "check-ins-im-online-coaching"] as const;
export const guideSlugsMore = ["fitness-coaching-plattform", "kunden-gewinnen-online-coaching", "online-coaching-preise-kalkulieren", "makros-berechnen", "trainingsplan-erstellen"] as const;
export const guideSlugsMore2 = ["personal-trainer-online-coaching", "ernaehrungscoaching-online", "abnehmen-ohne-muskelverlust", "muskelaufbau-anfaenger", "fortschritt-messen", "kunden-motivieren-online-coaching", "datenschutz-im-fitness-coaching", "gewohnheiten-aufbauen"] as const;
export const guideSlugs = [...guideSlugsFirst, ...guideSlugsMore, ...guideSlugsMore2] as const;
export type GuideSlugMore = (typeof guideSlugsMore)[number];
export type GuideSlugMore2 = (typeof guideSlugsMore2)[number];
export type GuideSlug = (typeof guideSlugs)[number];

export const isGuideSlug = (v: unknown): v is GuideSlug => typeof v === "string" && (guideSlugs as readonly string[]).includes(v);

export interface GuideMeta {
  slug: GuideSlug;
  /** Erscheinungs- und Aktualisierungsdatum (ISO) */
  published: string;
  updated: string;
  /** Wer soll angesprochen werden: Coaches (Aufruf zur Testphase) oder alle (Aufruf zu den Rechnern) */
  audience: "coach" | "all";
}

export const guides: readonly GuideMeta[] = [
  { slug: "online-coaching-starten", published: "2026-12-13", updated: "2026-12-13", audience: "coach" },
  { slug: "coaching-software-auswaehlen", published: "2026-12-13", updated: "2026-12-13", audience: "coach" },
  { slug: "kalorienbedarf-berechnen", published: "2026-12-13", updated: "2026-12-13", audience: "all" },
  { slug: "check-ins-im-online-coaching", published: "2026-12-13", updated: "2026-12-13", audience: "coach" },
  { slug: "fitness-coaching-plattform", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "kunden-gewinnen-online-coaching", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "online-coaching-preise-kalkulieren", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "makros-berechnen", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
  { slug: "trainingsplan-erstellen", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
  { slug: "personal-trainer-online-coaching", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "ernaehrungscoaching-online", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "abnehmen-ohne-muskelverlust", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
  { slug: "muskelaufbau-anfaenger", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
  { slug: "fortschritt-messen", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
  { slug: "kunden-motivieren-online-coaching", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "datenschutz-im-fitness-coaching", published: "2026-12-17", updated: "2026-12-17", audience: "coach" },
  { slug: "gewohnheiten-aufbauen", published: "2026-12-17", updated: "2026-12-17", audience: "all" },
];

export const findGuide = (slug: string) => guides.find((g) => g.slug === slug);
