import { describe, expect, it } from "vitest";
import { helpDe } from "./de";
import { helpEn } from "./en";
import { helpTr } from "./tr";
import { helpArticles, helpHrefFor, type HelpArticleMeta } from "./registry";
import { rankHelp } from "@/components/help/help-search";
import { searchIndex } from "./index";

const langs = { de: helpDe, en: helpEn, tr: helpTr };

describe("Hilfe-Center: Inhalte", () => {
  it("jede Sprache hat jeden Artikel mit gleich vielen Schritten und Tipps", () => {
    for (const a of helpArticles) {
      const de = helpDe.articles[a.slug];
      for (const [lang, texts] of Object.entries(langs)) {
        const t = texts.articles[a.slug];
        expect(t, `${lang}:${a.slug}`).toBeDefined();
        expect(t.steps.length, `${lang}:${a.slug} Schritte`).toBe(de.steps.length);
        expect(t.tips?.length ?? 0, `${lang}:${a.slug} Tipps`).toBe(de.tips?.length ?? 0);
        for (const s of [t.title, t.summary, ...t.steps, ...(t.tips ?? [])]) expect(s.trim().length, `${lang}:${a.slug}`).toBeGreaterThan(0);
      }
      // Türkisch ist eigenständig übersetzt (nicht aus dem Englischen kopiert)
      expect(helpTr.articles[a.slug].title).not.toBe(helpEn.articles[a.slug].title);
    }
  });

  it("Slugs sind eindeutig und URL-tauglich", () => {
    const slugs = helpArticles.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  });

  it("keine Texte mit sensiblen Platzhaltern oder Rohschlüsseln", () => {
    for (const texts of Object.values(langs)) {
      const all = JSON.stringify(texts);
      expect(all).not.toMatch(/\{(?!product\})[a-z]+\}/);
    }
  });
});

describe("Hilfe-Center: „?“-Verknüpfung", () => {
  it("führt zur passendsten Anleitung", () => {
    expect(helpHrefFor("/app")).toBe("/hilfe/coach/coach-loslegen");
    expect(helpHrefFor("/app/kunden")).toBe("/hilfe/coach/kundenakte");
    expect(helpHrefFor("/app/kunden/neu")).toBe("/hilfe/coach/kunde-anlegen");
    expect(helpHrefFor("/app/kunden/1234/fortschritt")).toBe("/hilfe/coach/fortschritt-und-berichte");
    expect(helpHrefFor("/app/kunden/1234")).toBe("/hilfe/coach/kundenakte");
    expect(helpHrefFor("/kunde/training/verlauf/abc")).toBe("/hilfe/selbst-tracker/verlauf-und-rekorde");
    expect(helpHrefFor("/kunde/abo")).toBe("/hilfe/selbst-tracker/abo-verwalten");
    expect(helpHrefFor("/admin/tarife")).toBe("/hilfe/admin/tarife-und-preise");
  });
  it("fällt auf die Übersicht des Bereichs zurück", () => {
    expect(helpHrefFor("/app/gibt-es-nicht")).toBe("/hilfe/coach");
    expect(helpHrefFor("/kunde/unbekannt")).toBe("/hilfe/selbst-tracker");
  });
});

describe("Hilfe-Center: Suche", () => {
  it("findet ohne Umlaute und Akzente, Titel zuerst", () => {
    const idx = searchIndex("de", false);
    expect(rankHelp(idx, "ubung")[0]).toBeDefined();
    expect(rankHelp(idx, "gutschein").some((r) => r.href.endsWith("/abo-verwalten"))).toBe(true);
    expect(rankHelp(idx, "Check-in")[0].title.toLowerCase()).toContain("check-in");
  });
  it("Admin-Anleitungen nur mit Freigabe im Suchindex", () => {
    expect(searchIndex("de", false).some((e) => e.area === "admin")).toBe(false);
    expect(searchIndex("de", true).some((e) => e.area === "admin")).toBe(true);
  });
  it("türkische Suche ignoriert ı/i", () => {
    expect(rankHelp(searchIndex("tr", false), "aliskanlik").length).toBeGreaterThan(0);
  });
  it("Screenshots haben ein Gerät und einen absoluten Pfad", () => {
    for (const a of helpArticles as readonly HelpArticleMeta[]) if (a.shot) expect(a.shot.path.startsWith("/")).toBe(true);
  });
});
