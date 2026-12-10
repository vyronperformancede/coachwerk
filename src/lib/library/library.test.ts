import { describe, expect, it } from "vitest";
import { normalizeHttpsUrl, parseTags } from "./index";

describe("Bibliothek-Hilfen", () => {
  it("Tags normalisieren und prüfen", () => {
    expect(parseTags("Schlaf, Regeneration ,  schlaf, ")).toEqual(["schlaf", "regeneration"]);
    expect(parseTags("")).toEqual([]);
    expect(parseTags("ok, {kaputt}")).toBeNull();
    expect(parseTags(Array.from({ length: 21 }, (_, i) => `t${i}`).join(","))).toBeNull();
  });
  it("nur https-Links", () => {
    expect(normalizeHttpsUrl(" https://example.org/a?b=1 ")).toBe("https://example.org/a?b=1");
    expect(normalizeHttpsUrl("http://example.org")).toBeNull();
    expect(normalizeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeHttpsUrl("https://user:pw@example.org")).toBeNull();
    expect(normalizeHttpsUrl("")).toBeNull();
  });
});
