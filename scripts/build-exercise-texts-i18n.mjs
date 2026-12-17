// Baut die Migration mit englischen und türkischen Beschreibungs- und Ausführungstexten der globalen Übungsbibliothek
// aus supabase/seed-data/exercises/{en,tr}/*.txt. Format je Zeile: slug|beschreibung|schritte (;)|fehler (;)
// Prüft gegen die deutsche Quelle (supabase/seed-data/exercises/*.txt): jeder Slug genau einmal, gleiche Anzahl
// Schritte und Fehler. Aufruf: node scripts/build-exercise-texts-i18n.mjs
import { readdir, readFile, writeFile } from "node:fs/promises";

const dir = "supabase/seed-data/exercises";
const out = "supabase/migrations/20261217020000_exercise_texts_i18n.sql";
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arr = (list) => (list.length ? `array[${list.map(q).join(",")}]::text[]` : `'{}'::text[]`);
const split = (s) => s.split(";").map((x) => x.trim()).filter(Boolean);

async function readRows(path, fields) {
  const rows = [];
  for (const file of (await readdir(path)).filter((f) => f.endsWith(".txt")).sort()) {
    const lines = (await readFile(`${path}/${file}`, "utf8")).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    for (const [i, line] of lines.entries()) {
      const f = line.split("|").map((x) => x.trim());
      if (f.length !== fields) throw new Error(`${path}/${file}:${i + 1}: ${f.length} Felder statt ${fields}`);
      rows.push({ file, f });
    }
  }
  return rows;
}

const german = new Map();
for (const { f } of await readRows(dir, 13)) german.set(f[0], { desc: f[9], steps: split(f[10]), mistakes: split(f[11]) });

const texts = {};
for (const locale of ["en", "tr"]) {
  const map = new Map();
  for (const { file, f } of await readRows(`${dir}/${locale}`, 4)) {
    const [slug, desc, steps, mistakes] = f;
    const de = german.get(slug);
    if (!de) throw new Error(`${locale}/${file}: unbekannter Slug ${slug}`);
    if (map.has(slug)) throw new Error(`${locale}: doppelter Slug ${slug}`);
    const row = { desc, steps: split(steps), mistakes: split(mistakes) };
    if (!desc) throw new Error(`${locale}/${slug}: Beschreibung fehlt`);
    if (row.steps.length !== de.steps.length) throw new Error(`${locale}/${slug}: ${row.steps.length} Schritte statt ${de.steps.length}`);
    if (row.mistakes.length !== de.mistakes.length) throw new Error(`${locale}/${slug}: ${row.mistakes.length} Fehler statt ${de.mistakes.length}`);
    map.set(slug, row);
  }
  const missing = [...german.keys()].filter((s) => !map.has(s));
  if (missing.length) throw new Error(`${locale}: fehlende Slugs ${missing.join(", ")}`);
  texts[locale] = map;
}

const values = [...german.keys()].map((slug) => {
  const en = texts.en.get(slug);
  const tr = texts.tr.get(slug);
  return `  (${q(slug)}, ${q(en.desc)}, ${q(tr.desc)}, ${arr(en.steps)}, ${arr(tr.steps)}, ${arr(en.mistakes)}, ${arr(tr.mistakes)})`;
});

const sql = `-- AUTOMATISCH ERZEUGT durch scripts/build-exercise-texts-i18n.mjs – nicht manuell bearbeiten.
-- Englische und türkische Beschreibungen, Ausführungsschritte und häufige Fehler der globalen Übungsbibliothek
-- (${values.length} Übungen). Die App zeigt je nach Sprache *_en bzw. *_tr, sonst die deutsche Fassung.
alter table public.exercises
  add column if not exists description_en text check (char_length(description_en) <= 4000),
  add column if not exists description_tr text check (char_length(description_tr) <= 4000),
  add column if not exists instructions_en text[] not null default '{}',
  add column if not exists instructions_tr text[] not null default '{}',
  add column if not exists common_mistakes_en text[] not null default '{}',
  add column if not exists common_mistakes_tr text[] not null default '{}';

update public.exercises e
set description_en = v.description_en,
    description_tr = v.description_tr,
    instructions_en = v.instructions_en,
    instructions_tr = v.instructions_tr,
    common_mistakes_en = v.common_mistakes_en,
    common_mistakes_tr = v.common_mistakes_tr
from (values
${values.join(",\n")}
) as v(slug, description_en, description_tr, instructions_en, instructions_tr, common_mistakes_en, common_mistakes_tr)
where e.slug = v.slug and e.organization_id is null;
`;
await writeFile(out, sql);
console.log(`${values.length} Übungen mit en/tr-Texten geschrieben: ${out}`);
