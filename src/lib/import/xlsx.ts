import { unzipSync, strFromU8 } from "fflate";

/**
 * Minimaler XLSX-Leser (Office Open XML): liest das erste Tabellenblatt als Zeilen/Zellen-Text.
 * Unterstützt geteilte Zeichenketten, Inline-Strings, Zahlen, Wahrheitswerte und Formel-Ergebnisse.
 * Schutz vor ZIP-Bomben über eine Obergrenze der entpackten Größe.
 */
const MAX_UNZIPPED = 30 * 1024 * 1024;

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&");

/** Text aller <t>-Knoten eines XML-Fragments (Rich-Text-Läufe werden verbunden). */
const textOf = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");

/** Spaltenbuchstaben (A, B, …, AA) → Index ab 0 */
export function colIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function readXlsx(bytes: Uint8Array): string[][] {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      total += f.originalSize;
      if (total > MAX_UNZIPPED) throw new Error("xlsx_too_large");
      return f.name === "xl/sharedStrings.xml" || f.name === "xl/workbook.xml" || f.name === "xl/_rels/workbook.xml.rels" || f.name.startsWith("xl/worksheets/sheet");
    },
  });
  const shared: string[] = [];
  const ss = files["xl/sharedStrings.xml"];
  if (ss) for (const m of strFromU8(ss).matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]));

  // Erstes Blatt laut Arbeitsmappe ermitteln (Fallback: sheet1.xml)
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wb = files["xl/workbook.xml"], rels = files["xl/_rels/workbook.xml.rels"];
  if (wb && rels) {
    const rid = strFromU8(wb).match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
    const target = rid ? strFromU8(rels).match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`))?.[1]
      ?? strFromU8(rels).match(new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`))?.[1] : undefined;
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const sheet = files[sheetPath];
  if (!sheet) throw new Error("xlsx_no_sheet");
  const xml = strFromU8(sheet);
  const rows: string[][] = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1], inner = cm[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value = "";
      if (type === "s" && v !== undefined) value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = textOf(inner);
      else if (type === "b") value = v === "1" ? "true" : "false";
      else if (v !== undefined) value = decode(v);
      const idx = ref ? colIndex(ref) : row.length;
      if (idx > 200) continue;
      while (row.length < idx) row.push("");
      row[idx] = value;
    }
    if (row.some((c) => c.trim() !== "")) rows.push(row);
  }
  return rows;
}
