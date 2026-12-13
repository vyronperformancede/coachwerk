import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { guideDe } from "./de";
import { guideEn } from "./en";
import { guideTr } from "./tr";
import { guides, guideSlugs } from "./registry";
import { guideText, parseLinks, readingMinutes } from "./index";

const langs = { de: guideDe, en: guideEn, tr: guideTr };

/** Interner Pfad → existiert eine passende Seite unter src/app/(public)? */
function routeExists(path: string): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/$/, "");
  if (clean.startsWith("/ratgeber/")) return (guideSlugs as readonly string[]).includes(clean.slice("/ratgeber/".length));
  if (clean.startsWith("/hilfe/")) return existsSync("src/app/(public)/hilfe/[bereich]/page.tsx");
  return existsSync(`src/app/(public)${clean}/page.tsx`);
}

describe("Ratgeber: Inhalte", () => {
  it("jede Sprache hat jeden Artikel mit gleichem Aufbau", () => {
    for (const g of guides) {
      const de = guideDe[g.slug];
      for (const [lang, texts] of Object.entries(langs)) {
        const t = texts[g.slug];
        expect(t, `${lang}:${g.slug}`).toBeDefined();
        expect(t.sections.length, `${lang}:${g.slug} Abschnitte`).toBe(de.sections.length);
        t.sections.forEach((s, i) => {
          expect(s.paragraphs.length, `${lang}:${g.slug}#${i} Absätze`).toBe(de.sections[i].paragraphs.length);
          expect(s.list?.length ?? 0, `${lang}:${g.slug}#${i} Liste`).toBe(de.sections[i].list?.length ?? 0);
        });
        expect(t.faq.length, `${lang}:${g.slug} FAQ`).toBe(de.faq.length);
        expect(t.metaTitle.length, `${lang}:${g.slug} Seitentitel zu lang`).toBeLessThanOrEqual(60);
        expect(t.description.length, `${lang}:${g.slug} Beschreibung`).toBeGreaterThanOrEqual(110);
        expect(t.description.length, `${lang}:${g.slug} Beschreibung`).toBeLessThanOrEqual(175);
      }
      expect(guideTr[g.slug].title).not.toBe(guideEn[g.slug].title);
    }
  });

  it("alle Links im Text zeigen auf vorhandene interne Seiten", () => {
    for (const [lang, texts] of Object.entries(langs)) {
      const all = Object.values(texts).flatMap((a) => [a.intro, ...a.sections.flatMap((s) => [...s.paragraphs, ...(s.list ?? [])]), ...a.faq.map((f) => f.a)]);
      for (const s of all) for (const p of parseLinks(s)) if (p.href) expect(routeExists(p.href), `${lang}: ${p.href}`).toBe(true);
      // Keine kaputten Link-Reste
      expect(JSON.stringify(texts)).not.toMatch(/\]\((?!\/)/);
    }
  });

  it("Produktname wird eingesetzt, Lesedauer ist plausibel", () => {
    const t = guideText("de", "check-ins-im-online-coaching");
    expect(JSON.stringify(t)).not.toContain("{product}");
    expect(readingMinutes(t)).toBeGreaterThanOrEqual(3);
  });

  it("parseLinks zerlegt Text und Links", () => {
    expect(parseLinks("A [B](/c) D")).toEqual([{ text: "A " }, { text: "B", href: "/c" }, { text: " D" }]);
    expect(parseLinks("[x](https://evil.example)")).toEqual([{ text: "[x](https://evil.example)" }]);
  });
});
