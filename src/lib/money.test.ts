import { describe, expect, it } from "vitest";
import { centsToInput, normalizeIban, parseMoney } from "./money";

describe("parseMoney", () => {
  it("deutsche und englische Schreibweise", () => {
    expect(parseMoney("149,90")).toBe(14990);
    expect(parseMoney("1.234,50")).toBe(123450);
    expect(parseMoney("149.9")).toBe(14990);
    expect(parseMoney(" 12 ")).toBe(1200);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("12,345")).toBe("invalid");
    expect(parseMoney("-5")).toBe("invalid");
    expect(parseMoney("abc")).toBe("invalid");
  });
  it("Cent zurück in Eingabe", () => {
    expect(centsToInput(14990)).toBe("149,90");
    expect(centsToInput(null)).toBe("");
  });
});

describe("normalizeIban", () => {
  it("prüft Prüfziffer", () => {
    expect(normalizeIban("DE02 1203 0000 0000 2020 51")).toBe("DE02120300000000202051");
    expect(normalizeIban("DE03120300000000202051")).toBe("invalid");
    expect(normalizeIban("")).toBeNull();
    expect(normalizeIban("XX")).toBe("invalid");
  });
});
