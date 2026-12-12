// Baut die Daten-Migration der Grunddatenbank aus supabase/seed-data/bls/bls_4_0.csv (aus der BLS-4.0-Datei extrahiert,
// siehe scripts/bls/extract_bls.py) und supabase/seed-data/bls/curated.tsv (eigene Anzeigenamen DE/EN/TR, Suchbegriffe, Portionen).
// Quelle der Nährwerte: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. Karlsruhe.
// Aufruf: node scripts/bls/build-bls-migration.mjs
import { readFile, writeFile } from "node:fs/promises";

const OUT = "supabase/migrations/20261212003100_base_foods_bls_data.sql";
const q = (s) => (s === null || s === undefined || s === "" ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const n = (s) => (s === "" || s === undefined ? "null" : String(Number(s)));

function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const [header, ...data] = parseCsv(await readFile("supabase/seed-data/bls/bls_4_0.csv", "utf8"));
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const curated = new Map();
for (const line of (await readFile("supabase/seed-data/bls/curated.tsv", "utf8")).split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("code\t")) continue;
  const [code, de, en, tr, aliases, portions] = line.split("\t");
  if (curated.has(code)) throw new Error(`Doppelter Code ${code}`);
  const ps = portions.split(";").filter(Boolean).map((p) => {
    const [pde, pen, ptr, g] = p.split("|");
    if (!pde || !pen || !ptr || !(Number(g) > 0)) throw new Error(`${code}: Portion ungültig: ${p}`);
    return { de: pde, en: pen, tr: ptr, g: Number(g) };
  });
  curated.set(code, { de, en, tr, aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean), portions: ps });
}

const ML_CODES = new Set(["M111300", "M111200", "M113200", "M113300", "C660000", "H841100", "H800000", "M2S8300", "F603600", "F110600", "F601600"]);
const seen = new Set();
const values = data.filter((r) => r.length >= header.length).map((r) => {
  const code = r[idx.code];
  seen.add(code);
  const c = curated.get(code);
  const sourceDe = r[idx.name_de];
  // Getränke in ml (BLS-Werte gelten je 100 g; bei Getränken weicht die Dichte nur gering von 1 ab)
  const unit = /^[NP]/.test(code) || ML_CODES.has(code) ? "ml" : "g";
  return `(${q(code)},${q(sourceDe)},${q(c?.de ?? sourceDe)},${q(c?.en ?? r[idx.name_en])},${q(c?.tr ?? null)},'${(c ? c.aliases.join("|") : "").replace(/'/g, "''")}','${unit}',`
    + `${n(r[idx.kcal])},${n(r[idx.protein_g])},${n(r[idx.carbs_g])},${n(r[idx.fat_g])},${n(r[idx.fiber_g])},${n(r[idx.sugar_g])},${n(r[idx.salt_g])},`
    + `${q(r[idx.micros] || "{}")}::jsonb,${q(JSON.stringify(c?.portions ?? []))}::jsonb,${c ? "true" : "false"})`;
});
for (const code of curated.keys()) if (!seen.has(code)) throw new Error(`Kuratierter Code ${code} fehlt in der BLS-Datei`);

const sql = `-- AUTOMATISCH ERZEUGT durch scripts/bls/build-bls-migration.mjs – nicht manuell bearbeiten.
-- Grunddatenbank: ${values.length} Lebensmittel aus dem BLS 4.0, davon ${curated.size} mit eigenen Anzeigenamen (DE/EN/TR),
-- Suchbegriffen und Haushaltsmaßen. Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. Karlsruhe.
insert into public.base_foods (source_code, source_name_de, name_de, name_en, name_tr, aliases, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, salt_g, micros, portions, curated) values
${values.join(",\n")}
on conflict (source_code) do update set
  source_name_de = excluded.source_name_de, name_de = excluded.name_de, name_en = excluded.name_en, name_tr = excluded.name_tr,
  aliases = excluded.aliases, unit = excluded.unit, kcal = excluded.kcal, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g, fiber_g = excluded.fiber_g, sugar_g = excluded.sugar_g, salt_g = excluded.salt_g, micros = excluded.micros,
  portions = excluded.portions, curated = excluded.curated;
`;
await writeFile(OUT, sql);
console.log(`${values.length} Lebensmittel, ${curated.size} kuratiert → ${OUT}`);
