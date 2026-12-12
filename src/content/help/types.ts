import type { HelpArea, HelpGroup, HelpSlug } from "./registry";

export interface HelpArticleText {
  title: string;
  /** Ein Satz: worum geht es? */
  summary: string;
  /** Nummerierte Schritte, je ein kurzer Satz. */
  steps: string[];
  tips?: string[];
}

export interface HelpTexts {
  areas: Record<HelpArea, { title: string; intro: string; short: string }>;
  groups: Record<HelpGroup, string>;
  articles: Record<HelpSlug, HelpArticleText>;
}
