import { describe, expect, it } from "vitest";
import { csvCell, parseCsv, toCsv } from "./csv";

describe("parseCsv", () => {
  it("erkennt Semikolon und Anführungszeichen", () => {
    expect(parseCsv('first_name;last_name\n"Max ""M""";Muster\n\nAnna;"A;B"')).toEqual([
      ["first_name", "last_name"], ['Max "M"', "Muster"], ["Anna", "A;B"],
    ]);
  });
  it("entfernt BOM und verarbeitet CRLF", () => {
    expect(parseCsv("﻿a,b\r\n1,2\r\n")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("csvCell", () => {
  it("neutralisiert Formeln", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@SUM")).toBe("'@SUM");
  });
  it("quotet Sonderzeichen", () => {
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
  });
  it("toCsv mit BOM", () => {
    expect(toCsv(["x"], [[1]])).toBe("﻿x\r\n1");
  });
});
