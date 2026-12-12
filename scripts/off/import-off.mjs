#!/usr/bin/env node
/**
 * Lädt den Open-Food-Facts-Auszug (TSV aus extract_off.py) in public.brand_foods – lokal per psql-COPY oder in der
 * Cloud über die Supabase Management API (SQL in Paketen), weil die Datenbank aus der Sandbox nicht direkt erreichbar ist.
 *
 *   SB_REF=<projekt-ref> SB_MGMT_TOKEN=<sbp_…> node scripts/off/import-off.mjs subset.tsv
 *
 * Aktualisieren: einfach erneut ausführen. Vorhandene Barcodes werden überschrieben, Produkte, die im neuen Auszug
 * fehlen, werden am Ende entfernt (bereits übernommene Lebensmittel in `foods` bleiben unberührt).
 * Daten: Open Food Facts, Open Database License (ODbL) 1.0.
 */
import fs from "node:fs";
import readline from "node:readline";

const [file] = process.argv.slice(2);
const ref = process.env.SB_REF;
const token = process.env.SB_MGMT_TOKEN;
if (!file || !ref || !token) {
  console.error("Aufruf: SB_REF=… SB_MGMT_TOKEN=… node scripts/off/import-off.mjs <subset.tsv>");
  process.exit(1);
}
const CHUNK = Number(process.env.CHUNK ?? 2000);
const COLS = ["barcode", "name", "brand", "unit", "kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "salt_g", "serving_size", "serving_label", "sold_de", "sold_tr", "scans"];
const TEXT = new Set(["barcode", "name", "brand", "unit", "serving_label"]);

async function sql(query) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query }),
    });
    const t = await r.text();
    if (r.ok) return JSON.parse(t);
    if (r.status >= 500 || r.status === 429) { await new Promise((s) => setTimeout(s, 3000 * (i + 1))); continue; }
    throw new Error(`${r.status} ${t.slice(0, 300)}`);
  }
  throw new Error("Management API nicht erreichbar");
}

const lit = (col, v) => {
  if (v === "" || v === undefined) return "null";
  if (col === "unit") return `'${v === "ml" ? "ml" : "g"}'::public.food_unit`;
  if (col === "sold_de" || col === "sold_tr") return v === "t" ? "true" : "false";
  if (TEXT.has(col)) return `'${v.replace(/'/g, "''")}'`;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "null";
};

const started = (await sql("select now() as t"))[0].t;
const upsert = (rows) => sql(
  `insert into public.brand_foods (${COLS.join(", ")}, imported_at) values\n` +
  rows.map((r) => `(${COLS.map((c, i) => lit(c, r[i])).join(",")}, now())`).join(",\n") +
  `\non conflict (barcode) do update set ${COLS.slice(1).map((c) => `${c} = excluded.${c}`).join(", ")}, imported_at = excluded.imported_at`,
);

let batch = [];
let total = 0;
const rl = readline.createInterface({ input: fs.createReadStream(file, "utf8"), crlfDelay: Infinity });
for await (const line of rl) {
  if (!line) continue;
  batch.push(line.split("\t"));
  if (batch.length >= CHUNK) { await upsert(batch); total += batch.length; batch = []; process.stdout.write(`\r${total}`); }
}
if (batch.length) { await upsert(batch); total += batch.length; }
const removed = await sql(`with d as (delete from public.brand_foods where imported_at < '${started}' returning 1) select count(*)::int as n from d`);
const [stats] = await sql("select count(*)::int as n, pg_size_pretty(pg_total_relation_size('public.brand_foods')) as size from public.brand_foods");
console.log(`\nimportiert ${total}, entfernt ${removed[0].n}, gesamt ${stats.n} (${stats.size})`);
