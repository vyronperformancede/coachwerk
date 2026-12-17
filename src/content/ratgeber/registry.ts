/**
 * Ratgeber (/ratgeber): Fachartikel für die Google-Suche. Aufbau unabhängig von der Sprache, Texte je Sprache in
 * `de.ts`, `en.ts`, `tr.ts` (gleiche Schlüssel, per Unit-Test geprüft). Die Adresse ist in allen Sprachen gleich.
 * Links im Text: `[Linktext](/pfad)` – nur interne Pfade.
 */
export const guideSlugsFirst = ["online-coaching-starten", "coaching-software-auswaehlen", "kalorienbedarf-berechnen", "check-ins-im-online-coaching"] as const;
export const guideSlugsMore = ["fitness-coaching-plattform", "kunden-gewinnen-online-coaching", "online-coaching-preise-kalkulieren", "makros-berechnen", "trainingsplan-erstellen"] as const;
export const guideSlugs = [...guideSlugsFirst, ...guideSlugsMore] as const;
export type GuideSlugMore = (typeof guideSlugsMore)[number];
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
];

export const findGuide = (slug: string) => guides.find((g) => g.slug === slug);
