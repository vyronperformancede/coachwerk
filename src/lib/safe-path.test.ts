import { describe, expect, it } from "vitest";
import { isSafeInternalPath } from "./safe-path";

describe("isSafeInternalPath", () => {
  it("erlaubt interne Pfade", () => {
    for (const p of ["/app", "/kunde/training?x=1", "/app/kunden/123#notizen"]) expect(isSafeInternalPath(p)).toBe(true);
  });
  it("lehnt externe und verschleierte Ziele ab", () => {
    for (const p of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "https://evil.example", "javascript:alert(1)", "", "app", "/%5Cevil", 42, null, "/" + "a".repeat(600)]) {
      expect(isSafeInternalPath(p), String(p)).toBe(p === "/%5Cevil");
    }
  });
});
