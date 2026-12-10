// Baut die Migration der globalen Übungsbibliothek aus supabase/seed-data/exercises/*.txt
// Format je Zeile (Felder mit | getrennt, Listen mit ;):
// slug|name_de|name_en|primary|secondary|equipment|difficulty(1-3)|measure|unilateral(0/1)|beschreibung|schritte|fehler|tags
// Alle Texte sind eigenständig verfasst (keine Übernahme fremder Inhalte).
import { readdir, readFile, writeFile } from "node:fs/promises";

const MUSCLES = new Set(["chest","back","shoulders","biceps","triceps","forearms","quadriceps","hamstrings","glutes","calves","abs","full_body","mobility","cardio","rehab_general"]);
const EQUIP = new Set(["barbell","dumbbell","cable","machine","bodyweight","kettlebell","band","smith_machine","trx","other"]);
const MEASURE = new Set(["reps_weight","reps","time","distance","time_distance"]);
const dir = "supabase/seed-data/exercises";
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arr = (list, type = "text") => (list.length ? `array[${list.map(q).join(",")}]::${type}[]` : `'{}'::${type}[]`);

const rows = [];
const slugs = new Set();
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".txt")).sort()) {
  const lines = (await readFile(`${dir}/${file}`, "utf8")).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  for (const [i, line] of lines.entries()) {
    const f = line.split("|");
    if (f.length !== 13) throw new Error(`${file}:${i + 1}: ${f.length} Felder statt 13`);
    const [slug, de, en, primary, secondary, equip, diff, measure, uni, desc, steps, mistakes, tags] = f.map((x) => x.trim());
    if (slugs.has(slug)) throw new Error(`Doppelter Slug ${slug}`);
    slugs.add(slug);
    const sec = secondary ? secondary.split(",").map((s) => s.trim()) : [];
    if (!MUSCLES.has(primary) || sec.some((s) => !MUSCLES.has(s))) throw new Error(`${slug}: Muskelgruppe ungültig`);
    if (!EQUIP.has(equip)) throw new Error(`${slug}: Equipment ${equip}`);
    if (!MEASURE.has(measure)) throw new Error(`${slug}: Messart ${measure}`);
    rows.push(`(${q(slug)},${q(de)},${q(en)},'${primary}',${arr(sec, "public.muscle_group")},'${equip}',${Number(diff)},'${measure}',${uni === "1"},${q(desc)},${arr(steps.split(";").map((s) => s.trim()).filter(Boolean))},${arr(mistakes.split(";").map((s) => s.trim()).filter(Boolean))},${arr(tags.split(",").map((s) => s.trim()).filter(Boolean))},'library')`);
  }
}
const sql = `-- AUTOMATISCH ERZEUGT durch scripts/build-exercise-seed.mjs – nicht manuell bearbeiten.
-- Globale Übungsbibliothek (${rows.length} Übungen), eigenständig verfasste Texte.
insert into public.exercises (slug, name_de, name_en, primary_muscle, secondary_muscles, equipment, difficulty, measure, is_unilateral, description, instructions, common_mistakes, tags, source) values
${rows.join(",\n")}
on conflict (slug) where organization_id is null do update set
  name_de = excluded.name_de, name_en = excluded.name_en, primary_muscle = excluded.primary_muscle,
  secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment, difficulty = excluded.difficulty,
  measure = excluded.measure, is_unilateral = excluded.is_unilateral, description = excluded.description,
  instructions = excluded.instructions, common_mistakes = excluded.common_mistakes, tags = excluded.tags;
`;
await writeFile("supabase/migrations/20261210000510_exercise_library.sql", sql);
console.log(`${rows.length} Übungen geschrieben.`);
