import { describe, expect, it } from "vitest";
import { bodySize, listLines, parseTipQuery, tipQuery } from "./tip-card";

describe("Tipp-Karten", () => {
  it("liest und schreibt die Adresse", () => {
    const q = tipQuery({ kind: "list", f: "story", title: "3 Tipps", body: "a\nb", author: "", lang: "en" });
    expect(parseTipQuery(new URLSearchParams(q))).toEqual({ kind: "list", f: "story", title: "3 Tipps", body: "a\nb", author: "", lang: "en" });
  });
  it("fällt bei ungültigen Werten zurück und kürzt", () => {
    const c = parseTipQuery(new URLSearchParams({ k: "x", f: "y", t: "x".repeat(200), lang: "fr" }));
    expect(c).toMatchObject({ kind: "tip", f: "post", lang: null });
    expect(c.title).toHaveLength(90);
  });
  it("macht Listenzeilen sauber", () => {
    expect(listLines("- Wasser\n\n2) Schlaf\n• Eiweiß\n4\n5\n6\n7")).toEqual(["Wasser", "Schlaf", "Eiweiß", "4", "5"]);
  });
  it("verkleinert lange Texte", () => {
    expect(bodySize(50, false)).toBeGreaterThan(bodySize(350, false));
    expect(bodySize(50, true)).toBeGreaterThan(bodySize(50, false));
  });
});
