import type { Locale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { guideDe } from "./de";
import { guideEn } from "./en";
import { guideTr } from "./tr";
import type { GuideSlug } from "./registry";
import type { GuideArticleText, GuideTexts } from "./types";

export * from "./registry";
export type { GuideArticleText, GuideSection, GuideTexts } from "./types";

const all: Record<Locale, GuideTexts> = { de: guideDe, en: guideEn, tr: guideTr };
const fill = (s: string) => s.replaceAll("{product}", brand.productName);

/** Texte eines Ratgeber-Artikels in einer Sprache, mit eingesetztem Produktnamen. */
export function guideText(locale: Locale, slug: GuideSlug): GuideArticleText {
  const a = (all[locale] ?? all.de)[slug];
  return {
    title: fill(a.title), metaTitle: fill(a.metaTitle), description: fill(a.description), intro: fill(a.intro),
    sections: a.sections.map((s) => ({ heading: fill(s.heading), paragraphs: s.paragraphs.map(fill), list: s.list?.map(fill) })),
    faq: a.faq.map((f) => ({ q: fill(f.q), a: fill(f.a) })),
  };
}

/** Lesedauer in Minuten (ca. 200 Wörter pro Minute). */
export function readingMinutes(t: GuideArticleText): number {
  const text = [t.intro, ...t.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]), ...t.faq.flatMap((f) => [f.q, f.a])].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
}

export type GuidePart = { text: string; href?: string };

/** Zerlegt einen Absatz mit `[Text](/pfad)`-Links in Teile. Nur interne Pfade werden zu Links. */
export function parseLinks(s: string): GuidePart[] {
  const parts: GuidePart[] = [];
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) parts.push({ text: s.slice(last, m.index) });
    parts.push({ text: m[1], href: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push({ text: s.slice(last) });
  return parts;
}
