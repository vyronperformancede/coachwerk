/**
 * Ratgeber (/ratgeber): Fachartikel für die Google-Suche. Aufbau unabhängig von der Sprache, Texte je Sprache in
 * `de.ts`, `en.ts`, `tr.ts` (gleiche Schlüssel, per Unit-Test geprüft). Die Adresse ist in allen Sprachen gleich.
 * Links im Text: `[Linktext](/pfad)` – nur interne Pfade.
 */
export const guideSlugs = ["online-coaching-starten", "coaching-software-auswaehlen", "kalorienbedarf-berechnen", "check-ins-im-online-coaching"] as const;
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
];

export const findGuide = (slug: string) => guides.find((g) => g.slug === slug);
