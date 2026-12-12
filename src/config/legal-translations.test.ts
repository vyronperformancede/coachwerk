import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { legalPlaceholders } from "./legal";

const docs = ["impressum", "datenschutz", "agb", "avv", "nutzungsbedingungen", "widerruf"] as const;
const dir = path.join(process.cwd(), "docs", "legal");
const read = (locale: string, doc: string) => readFileSync(path.join(dir, locale === "de" ? "" : locale, `${doc}.md`), "utf8");
const headings = (md: string) => md.split("\n").filter((l) => /^#{2,3} /.test(l)).map((l) => l.match(/^#+/)![0]);
const placeholders = (md: string) => [...md.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
const bullets = (md: string) => md.split("\n").filter((l) => l.startsWith("- ")).length;
const blocks = (md: string) => md.trim().split(/\n{2,}/).length;

describe("Übersetzte Rechtstexte (en/tr)", () => {
  it.each(docs.flatMap((d) => (["en", "tr"] as const).map((l) => [d, l] as const)))("%s (%s) hat dieselbe Gliederung und Platzhalter wie die deutsche Fassung", (doc, locale) => {
    const de = read("de", doc), tr = read(locale, doc);
    expect(headings(tr)).toEqual(headings(de));
    expect(placeholders(tr)).toEqual(placeholders(de));
    expect(bullets(tr)).toBe(bullets(de));
    expect(blocks(tr)).toBe(blocks(de));
    // Jede Zeile übersetzt (gleiche Zeilenzahl, damit optionale Angaben zeilenweise entfallen können)
    expect(tr.trim().split("\n").length).toBe(de.trim().split("\n").length);
  });

  it("übersetzt den Ländernamen in der Anschrift", () => {
    expect(legalPlaceholders({}, "en").address).toMatch(/Germany$/);
    expect(legalPlaceholders({}, "tr").address).toMatch(/Almanya$/);
    expect(legalPlaceholders({}).address).toMatch(/Deutschland$/);
  });
});
