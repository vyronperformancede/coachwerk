import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { guessMapping, jsonToTable, parseDate, parseImportFile, parseNumber, validateRow } from ".";
import { colIndex, readXlsx } from "./xlsx";

function xlsx(rows: (string | number)[][]) {
  const shared: string[] = [];
  const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
    const ref = `${String.fromCharCode(65 + ci)}${ri + 1}`;
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    shared.push(v);
    return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
  }).join("")}</row>`).join("");
  return zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/sharedStrings.xml": strToU8(`<sst>${shared.map((s) => `<si><t>${s.replace(/&/g, "&amp;")}</t></si>`).join("")}</sst>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${sheetRows}</sheetData></worksheet>`),
  });
}

describe("Dateien lesen", () => {
  it("CSV, JSON und Excel", () => {
    const csv = parseImportFile("k.csv", strToU8("Vorname;Nachname;E-Mail\nAnna;Muster;anna@example.org\n"));
    expect(csv).toMatchObject({ format: "csv", headers: ["Vorname", "Nachname", "E-Mail"], rows: [["Anna", "Muster", "anna@example.org"]] });
    const json = parseImportFile("k.json", strToU8(JSON.stringify({ clients: [{ name: "Ben B", tags: ["a", "b"] }, { name: "C", email: "c@x.de" }] })));
    expect(json).toMatchObject({ format: "json", headers: ["name", "tags", "email"], rows: [["Ben B", "a, b", ""], ["C", "", "c@x.de"]] });
    const x = parseImportFile("k.xlsx", xlsx([["Name", "Gewicht", "Datum"], ["Tom & Jerry", 82.5, 45292]]));
    expect(x).toMatchObject({ format: "xlsx", rows: [["Tom & Jerry", "82.5", "45292"]] });
  });
  it("Fehler: leer, keine Datenzeilen, unlesbar", () => {
    expect(parseImportFile("a.csv", new Uint8Array())).toEqual({ error: "import.errors.empty" });
    expect(parseImportFile("a.csv", strToU8("nur,kopf\n"))).toEqual({ error: "import.errors.noRows" });
    expect(parseImportFile("a.json", strToU8("{kaputt"))).toEqual({ error: "import.errors.unreadable" });
    expect(parseImportFile("a.xlsx", new Uint8Array([0x50, 0x4b, 1, 2]))).toEqual({ error: "import.errors.unreadable" });
  });
  it("Spaltenindex und lückenhafte Zeilen", () => {
    expect(colIndex("A1")).toBe(0);
    expect(colIndex("AA3")).toBe(26);
    const rows = readXlsx(zipSync({ "xl/worksheets/sheet1.xml": strToU8('<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="C1"><v>3</v></c></row></sheetData></worksheet>') }));
    expect(rows).toEqual([["a", "", "3"]]);
  });
  it("JSON ohne Liste wird abgelehnt", () => {
    expect(() => jsonToTable({ a: 1 })).toThrow();
  });
});

describe("Zuordnung und Prüfung", () => {
  it("errät Spalten aus deutschen und englischen Namen", () => {
    expect(guessMapping("clients", ["Vorname", "Nachname", "E-Mail", "Start Date"])).toMatchObject({ first_name: 0, last_name: 1, email: 2, coaching_start: 3, phone: null });
    expect(guessMapping("measurements", ["Email", "Datum", "Gewicht", "Taille"])).toMatchObject({ client_email: 0, date: 1, weight: 2, waist: 3 });
  });
  it("Datum und Zahl", () => {
    expect(parseDate("2026-03-01")).toBe("2026-03-01");
    expect(parseDate("1.3.2026")).toBe("2026-03-01");
    expect(parseDate("45292")).toBe("2024-01-01");
    expect(parseDate("31.02.2026")).toBeNull();
    expect(parseDate("03/01/2026")).toBeNull();
    expect(parseNumber("82,5 kg")).toBe(82.5);
    expect(parseNumber("1.234,5")).toBe(1234.5);
    expect(parseNumber("abc")).toBeNull();
  });
  it("Kunden: Name aufteilen, Pflichtfelder, ungültige E-Mail", () => {
    const m = guessMapping("clients", ["Name", "Email"]);
    expect(validateRow("clients", m, ["Anna Maria Muster", "ANNA@EXAMPLE.ORG"], 2)).toEqual({ row: 2, errors: [], values: { first_name: "Anna", last_name: "Maria Muster", email: "anna@example.org" } });
    expect(validateRow("clients", m, ["", "kaputt"], 3).errors).toEqual(["email:invalid", "first_name:required"]);
  });
  it("Übungen: Muskel/Gerät-Synonyme, unbekannte Werte", () => {
    const m = guessMapping("exercises", ["Übung", "Muskelgruppe", "Gerät"]);
    expect(validateRow("exercises", m, ["Bankdrücken", "Brust", "Langhantel"], 2).values).toMatchObject({ name: "Bankdrücken", primary_muscle: "chest", equipment: "barbell" });
    expect(validateRow("exercises", m, ["Bankdrücken", "Nase", ""], 3).errors).toEqual(["primary_muscle:unknown"]);
  });
  it("Messwerte: Kunde und mindestens ein Wert nötig", () => {
    const m = guessMapping("measurements", ["E-Mail", "Datum", "Gewicht"]);
    expect(validateRow("measurements", m, ["a@b.de", "01.02.2026", "80,1"], 2).values).toMatchObject({ client_email: "a@b.de", date: "2026-02-01", weight: 80.1 });
    expect(validateRow("measurements", m, ["", "01.02.2026", ""], 3).errors).toEqual(["client:required", "values:none"]);
  });
});
