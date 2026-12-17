// Beispieldaten fürs Zirkeltraining (Hilfe-Screenshots, Funktionsvideos): ein Zirkel-Plan im Entwurf (Coach-Demo)
// und abgeschlossene Zirkel-Trainings mit Ergebnis (AMRAP, klassischer Zirkel, EMOM) für Lena und Jana.
// Nur lokal, fiktive Daten.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

const NAMES = {
  program: { de: "Zirkel & AMRAP (Demo)", en: "Circuits & AMRAP (demo)", tr: "Devre ve AMRAP (demo)" },
  day: { de: "Ganzkörper-Zirkel", en: "Full-body circuit", tr: "Tüm vücut devresi" },
  amrap: { de: "AMRAP 15 – Kettlebell", en: "AMRAP 15 – kettlebell", tr: "AMRAP 15 – kettlebell" },
  circuit: { de: "Maschinen-Zirkel A", en: "Machine circuit A", tr: "Makine devresi A" },
  emom: { de: "EMOM 20 – Athletik", en: "EMOM 20 – athletic", tr: "EMOM 20 – atletik" },
  own: { de: "Bauch-Zirkel", en: "Core circuit", tr: "Karın devresi" },
};

/** Ein eigener, gespeicherter Zirkel („Meine Zirkel“) für den Selbst-Tracker; ersetzt vorhandene eigene Zirkel. */
export async function seedOwnCircuit(admin, { org, clientId, userId, locale = "de" }) {
  const ex = await ids(admin, ["bicycle-crunch", "plank", "mountain-climber", "glute-bridge"]);
  await admin.from("client_circuits").delete().eq("client_id", clientId);
  const list = [["bicycle-crunch", 20, null], ["plank", null, 40], ["mountain-climber", null, 30], ["glute-bridge", 15, null]]
    .filter(([slug]) => ex[slug]).map(([slug, reps, seconds]) => ({ exercise_id: ex[slug], reps, seconds }));
  must(await admin.from("client_circuits").insert({
    id: randomUUID(), organization_id: org, client_id: clientId, created_by: userId, name: NAMES.own[locale],
    config: { key: "A", mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 60, time_cap_s: null, interval_s: null }, exercises: list,
  }), "own circuit");
}

async function ids(admin, slugs) {
  const rows = must(await admin.from("exercises").select("id, slug").is("organization_id", null).in("slug", slugs), "exercises");
  return Object.fromEntries(rows.map((r) => [r.slug, r.id]));
}

/** Zirkel-Plan (Entwurf) in der Coach-Demo: klassischer Zirkel mit 5 Stationen, 3 Runden. Gibt die Programm-ID zurück. */
export async function seedCircuitProgram(admin, { org, coachUserId }) {
  const existing = (await admin.from("workout_programs").select("id").eq("organization_id", org).eq("description", "demo:circuits").maybeSingle()).data;
  if (existing) return existing.id;
  const ex = await ids(admin, ["goblet-squat", "push-up", "dumbbell-row", "kettlebell-swing", "mountain-climber"]);
  const programId = randomUUID(), versionId = randomUUID(), weekId = randomUUID(), dayId = randomUUID();
  must(await admin.from("workout_programs").insert({ id: programId, organization_id: org, name: NAMES.program.de, description: "demo:circuits", is_template: true, created_by: coachUserId }), "program");
  must(await admin.from("workout_program_versions").insert({ id: versionId, program_id: programId, organization_id: org, version: 1, status: "draft", created_by: coachUserId }), "version");
  must(await admin.from("workout_weeks").insert({ id: weekId, version_id: versionId, organization_id: org, week_index: 0 }), "week");
  must(await admin.from("workout_days").insert({
    id: dayId, week_id: weekId, organization_id: org, day_index: 0, name: NAMES.day.de,
    circuits: [{ key: "A", mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 90, time_cap_s: null, interval_s: null }],
  }), "day");
  const rows = [
    ["goblet-squat", 12, 12, null, 16], ["push-up", 10, 12, null, null], ["dumbbell-row", 12, 12, null, 20],
    ["kettlebell-swing", 15, 15, null, 16], ["mountain-climber", null, null, 30, null],
  ].map(([slug, min, max, secs, kg], i) => ({
    day_id: dayId, organization_id: org, exercise_id: ex[slug], sort_order: i, group_key: "A", sets: 3,
    reps_min: min, reps_max: max, duration_seconds: secs, weight_kg: kg,
  }));
  must(await admin.from("workout_exercises").insert(rows), "exercises");
  return programId;
}

/** Abgeschlossene Zirkel-Trainings (letzte Tage) mit Ergebnis und abgehakten Runden. */
export async function seedCircuitSessions(admin, { org, clientId }) {
  const have = must(await admin.from("workout_sessions").select("id").eq("client_id", clientId).neq("circuit_results", "[]").limit(1), "check");
  if (have.length) return;
  const slugs = ["kettlebell-swing", "goblet-squat", "push-up", "sit-up", "leg-press", "machine-chest-press", "lat-pulldown", "burpee"];
  const ex = await ids(admin, slugs);
  // Satz-Schnappschuss wie in der App: Name der Übung (wird in der Ansicht in die Oberflächensprache übersetzt)
  const names = Object.fromEntries(must(await admin.from("exercises").select("slug, name_de").is("organization_id", null).in("slug", slugs), "names").map((r) => [r.slug, r.name_de]));
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(18, 0, 0, 0); return d; };
  const sessions = [
    { title: NAMES.amrap.de, start: day(1), secs: 15 * 60 + 240, result: { key: "A", mode: "amrap", rounds_completed: 6, extra_exercises: 2, total_seconds: 900, round_seconds: [128, 141, 146, 150, 155, 162] },
      list: [["kettlebell-swing", 15, 16, 7], ["goblet-squat", 10, 16, 7], ["push-up", 10, null, 6], ["sit-up", 15, null, 6]] },
    { title: NAMES.circuit.de, start: day(3), secs: 14 * 60 + 32, result: { key: "A", mode: "circuit", rounds_completed: 3, extra_exercises: 0, total_seconds: 872, round_seconds: [248, 301, 323] },
      list: [["leg-press", 12, 80, 3], ["machine-chest-press", 12, 35, 3], ["lat-pulldown", 12, 40, 3]] },
    { title: NAMES.emom.de, start: day(5), secs: 20 * 60, result: { key: "A", mode: "emom", rounds_completed: 5, extra_exercises: 0, total_seconds: 1200, round_seconds: [240, 240, 240, 240, 240] },
      list: [["kettlebell-swing", 12, 16, 5], ["burpee", 8, null, 5], ["goblet-squat", 10, 16, 5], ["push-up", 10, null, 5]] },
  ];
  for (const s of sessions) {
    const id = randomUUID();
    const finished = new Date(s.start.getTime() + s.secs * 1000);
    must(await admin.from("workout_sessions").insert({
      id, organization_id: org, client_id: clientId, title: s.title, status: "completed", started_at: s.start.toISOString(),
      finished_at: finished.toISOString(), circuit_results: [s.result], perceived_exertion: 8,
    }), "session");
    const sets = s.list.flatMap(([slug, reps, kg, rounds], order) => Array.from({ length: rounds }, (_, i) => ({
      id: randomUUID(), session_id: id, organization_id: org, client_id: clientId, exercise_id: ex[slug], exercise_name: names[slug] ?? slug,
      exercise_order: order, set_index: i, set_type: "work", reps, weight_kg: kg, completed: true,
      completed_at: new Date(s.start.getTime() + (i + 1) * 60_000).toISOString(),
    })));
    must(await admin.from("workout_sets").insert(sets), "sets");
  }
}

/** Namen der Demo-Daten in die Sprache der Aufnahme bringen. */
export async function localizeCircuits(admin, locale) {
  const progs = must(await admin.from("workout_programs").select("id").eq("description", "demo:circuits"), "programs");
  for (const p of progs) {
    await admin.from("workout_programs").update({ name: NAMES.program[locale] }).eq("id", p.id);
    const versions = must(await admin.from("workout_program_versions").select("id").eq("program_id", p.id), "versions").map((v) => v.id);
    const weeks = must(await admin.from("workout_weeks").select("id").in("version_id", versions), "weeks").map((w) => w.id);
    await admin.from("workout_days").update({ name: NAMES.day[locale] }).in("week_id", weeks);
  }
  for (const l of ["de", "en", "tr"]) await admin.from("client_circuits").update({ name: NAMES.own[locale] }).eq("name", NAMES.own[l]);
  for (const k of ["amrap", "circuit", "emom"]) {
    for (const l of ["de", "en", "tr"]) await admin.from("workout_sessions").update({ title: NAMES[k][locale] }).eq("title", NAMES[k][l]);
  }
}
