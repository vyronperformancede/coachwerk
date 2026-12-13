import { describe, expect, it } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";

/** Suchmaschinen-Snippets: Seitentitel und Beschreibungen öffentlicher Seiten in einer Länge, die Google nicht abschneidet. */
describe("Seitentitel und Beschreibungen (SEO)", () => {
  for (const [locale, messages] of Object.entries(dictionaries)) {
    it(`${locale}: Titel ≤ 56 Zeichen (plus Marke), Beschreibung ≤ 160 Zeichen und eindeutig`, () => {
      const meta = messages.site.meta as Record<string, { title: string; description: string }>;
      const descriptions = new Set<string>();
      for (const [key, { title, description }] of Object.entries(meta)) {
        expect(title.length, `${locale}.${key}.title`).toBeLessThanOrEqual(56);
        expect(description.length, `${locale}.${key}.description`).toBeLessThanOrEqual(160);
        expect(descriptions.has(description), `${locale}.${key}.description doppelt`).toBe(false);
        descriptions.add(description);
      }
    });
  }
});
