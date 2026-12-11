import { describe, expect, it } from "vitest";
import { librarySlug, muscleImageUrl } from "./muscle-images";
import { MUSCLE_IMAGE_SLUGS } from "./muscle-image-slugs";
import { existsSync } from "node:fs";

describe("muscleImageUrl", () => {
  it("liefert die Datei je Sprache und fällt sonst auf Deutsch zurück", () => {
    expect(muscleImageUrl("bench-press", "en")).toBe("/uebungen/muskelbilder/en/bench-press.webp");
    expect(muscleImageUrl("bench-press", "tr")).toBe("/uebungen/muskelbilder/tr/bench-press.webp");
    expect(muscleImageUrl("bench-press", "fr")).toBe("/uebungen/muskelbilder/de/bench-press.webp");
  });
  it("gibt null für unbekannte oder fehlende Slugs", () => {
    expect(muscleImageUrl("eigene-uebung", "de")).toBeNull();
    expect(muscleImageUrl(null, "de")).toBeNull();
  });
  it("nur Bibliotheksübungen bekommen einen Slug", () => {
    expect(librarySlug({ slug: "bench-press", organization_id: null })).toBe("bench-press");
    expect(librarySlug({ slug: "bench-press", organization_id: "org" })).toBeNull();
  });
  it("für jeden Slug existiert jede Sprachdatei", () => {
    for (const slug of MUSCLE_IMAGE_SLUGS) {
      for (const lang of ["de", "en", "tr"]) expect(existsSync(`public/uebungen/muskelbilder/${lang}/${slug}.webp`)).toBe(true);
    }
  });
});
