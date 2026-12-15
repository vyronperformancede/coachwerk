import type { GuideSlug } from "./registry";

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  /** Optionale Aufzählung nach den Absätzen */
  list?: string[];
}

export interface GuideArticleText {
  /** Überschrift (H1) */
  title: string;
  /** Seitentitel für Google (max. ca. 60 Zeichen, ohne Marke) */
  metaTitle: string;
  /** Beschreibung für Google und Vorschau (ca. 120–160 Zeichen) */
  description: string;
  intro: string;
  sections: GuideSection[];
  faq: { q: string; a: string }[];
}

export type GuideTexts = Record<GuideSlug, GuideArticleText>;
