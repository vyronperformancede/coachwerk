import type { Locale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { helpDe } from "./de";
import { helpEn } from "./en";
import { helpTr } from "./tr";
import { articlesOf, helpArticles, type HelpArea, type HelpArticleMeta } from "./registry";
import type { HelpArticleText, HelpTexts } from "./types";

export * from "./registry";
export type { HelpArticleText, HelpTexts } from "./types";

const all: Record<Locale, HelpTexts> = { de: helpDe, en: helpEn, tr: helpTr };

const fill = (s: string) => s.replaceAll("{product}", brand.productName);

/** Hilfetexte einer Sprache mit eingesetztem Produktnamen. */
export function helpTexts(locale: Locale): HelpTexts {
  return all[locale] ?? all.de;
}

export function articleText(locale: Locale, slug: string): HelpArticleText {
  const a = helpTexts(locale).articles[slug as keyof HelpTexts["articles"]];
  return { title: fill(a.title), summary: fill(a.summary), steps: a.steps.map(fill), tips: a.tips?.map(fill) };
}

export const areaText = (locale: Locale, area: HelpArea) => {
  const a = helpTexts(locale).areas[area];
  return { title: fill(a.title), intro: fill(a.intro), short: fill(a.short) };
};

export const groupTitle = (locale: Locale, group: string) => fill(helpTexts(locale).groups[group as keyof HelpTexts["groups"]] ?? group);

/** Artikel eines Bereichs, nach Gruppen in Registry-Reihenfolge. */
export function groupedArticles(area: HelpArea): { group: string; articles: HelpArticleMeta[] }[] {
  const out: { group: string; articles: HelpArticleMeta[] }[] = [];
  for (const a of articlesOf(area)) {
    const last = out.at(-1);
    if (last && last.group === a.group) last.articles.push(a);
    else out.push({ group: a.group, articles: [a] });
  }
  return out;
}

/** Bild zum Artikel (nur wenn ein Screenshot vorgesehen ist). */
export const shotSrc = (locale: Locale, meta: HelpArticleMeta) => (meta.shot ? `/hilfe/${locale}/${meta.slug}.webp` : null);

export interface HelpSearchEntry { href: string; area: HelpArea; title: string; summary: string; text: string }

/** Suchindex (klein, wird an die Suchkomponente gegeben). Admin-Artikel nur auf Wunsch. */
export function searchIndex(locale: Locale, includeAdmin: boolean): HelpSearchEntry[] {
  return (helpArticles as readonly HelpArticleMeta[])
    .filter((a) => includeAdmin || a.area !== "admin")
    .map((a) => {
      const t = articleText(locale, a.slug);
      return { href: `/hilfe/${a.area}/${a.slug}`, area: a.area, title: t.title, summary: t.summary, text: [...t.steps, ...(t.tips ?? [])].join(" ") };
    });
}
