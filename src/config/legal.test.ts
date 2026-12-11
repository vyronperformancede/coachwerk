import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { legalPlaceholders, legalTextsActive, missingLegalFields } from "./legal";

const docs = ["impressum", "datenschutz", "agb", "avv"] as const;

describe("Rechtstexte", () => {
  it("sind aktiv (alle Pflichtangaben gesetzt)", () => {
    expect(missingLegalFields()).toEqual([]);
    expect(legalTextsActive()).toBe(true);
  });

  it.each(docs)("%s: alle Platzhalter sind bekannt, keine Entwurfs-/Ergänzungsmarker", (doc) => {
    const md = readFileSync(path.join(process.cwd(), "docs", "legal", `${doc}.md`), "utf8");
    const values = legalPlaceholders({ product: "X", domain: "x.test" });
    for (const [, key] of md.matchAll(/\{\{(\w+)\}\}/g)) expect(values, key).toHaveProperty(key);
    expect(md).not.toMatch(/Entwurf|bitte ergänzen|\[ergänzen|\[Regelungen|\[fehlt/i);
    expect(Object.values(values).join(" ")).not.toContain("[fehlt");
  });
});
