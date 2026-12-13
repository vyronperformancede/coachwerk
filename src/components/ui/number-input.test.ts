import { describe, expect, it } from "vitest";
import { parseDecimal } from "./number-input";

describe("parseDecimal", () => {
  it("versteht Komma und Punkt", () => {
    expect(parseDecimal("7,5")).toBe(7.5);
    expect(parseDecimal("7.5")).toBe(7.5);
    expect(parseDecimal(" 12 ")).toBe(12);
  });
  it("liefert null für leere oder unfertige Eingaben", () => {
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal(",")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});
