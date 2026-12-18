// Beispieldaten für die Coach-Werkzeuge: Fragen-Kiste, Klienten-Gedächtnis, Antwortzeit-Versprechen und eine
// zweite Planversion mit Begründung (Plan-Änderungen). Nur lokal, fiktiv, wiederholbar.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

const T = {
  de: {
    note: "Deine Schulter hat sich gemeldet: Schulterdrücken lassen wir erst mal weg. Dafür mehr Beine und Po mit einem Satz Kniebeuge extra, Rumänischem Kreuzheben und Hip Thrust.",
    q: ["Darf ich vor dem Training einen Espresso trinken?", "Mein linkes Knie zwickt bei Ausfallschritten. Soll ich sie weglassen?", "Wie viele Schritte sollte ich an Ruhetagen schaffen?"],
    a: "Ja, ein Espresso 30 bis 60 Minuten vorher ist völlig in Ordnung und kann sogar helfen.",
    m: ["Hochzeit der Schwester, will ins Kleid passen", "Hund heißt Bruno, geht morgens mit ihm laufen", "Prüfungsphase im Studium"],
  },
  en: {
    note: "Your shoulder has been complaining: we drop the overhead press for now. Instead more legs and glutes with an extra squat set, Romanian deadlifts and hip thrusts.",
    q: ["Can I have an espresso before training?", "My left knee twinges during lunges. Should I skip them?", "How many steps should I aim for on rest days?"],
    a: "Yes, an espresso 30 to 60 minutes before is totally fine and may even help.",
    m: ["Sister's wedding, wants to fit into the dress", "Dog is called Bruno, runs with him in the morning", "Exam period at university"],
  },
  tr: {
    note: "Omzun sinyal verdi: omuz presini şimdilik çıkarıyoruz. Bunun yerine ekstra bir squat seti, Romanya deadlift ve hip thrust ile daha fazla bacak ve kalça.",
    q: ["Antrenmandan önce espresso içebilir miyim?", "Lunge yaparken sol dizim sızlıyor. Bırakmalı mıyım?", "Dinlenme günlerinde kaç adım atmalıyım?"],
    a: "Evet, 30 ile 60 dakika önce bir espresso tamamen uygun ve hatta yardımcı olabilir.",
    m: ["Kız kardeşinin düğünü, elbiseye sığmak istiyor", "Köpeğinin adı Bruno, sabahları onunla koşuyor", "Üniversitede sınav dönemi"],
  },
};

/** Programm der Kundin: v2 mit Kniebeuge-Volumen +1 Satz, Schulterdrücken durch Rumänisches Kreuzheben ersetzt, Hip Thrust neu. */
async function planVersion2(admin, { org, clientId, coachUserId, t }) {
  const assignment = (await admin.from("program_assignments").select("program_id").eq("client_id", clientId).in("status", ["active", "scheduled"]).limit(1).maybeSingle()).data;
  if (!assignment) return;
  const programId = assignment.program_id;
  const versions = must(await admin.from("workout_program_versions").select("id, version, status").eq("program_id", programId).order("version"), "Versionen");
  // vorherige Demo-v2 entfernen, v1 wieder aktiv
  for (const v of versions.filter((x) => x.version > 1)) await admin.from("workout_program_versions").delete().eq("id", v.id);
  const v1 = versions.find((x) => x.version === 1);
  if (!v1) return;
  const ex = Object.fromEntries(must(await admin.from("exercises").select("id, slug").is("organization_id", null).in("slug", ["romanian-deadlift", "hip-thrust", "overhead-press", "back-squat"]), "Übungen").map((e) => [e.slug, e.id]));
  const v2 = randomUUID();
  must(await admin.from("workout_program_versions").insert({ id: v2, program_id: programId, organization_id: org, version: 2, status: "draft", created_by: coachUserId,
    change_note: t.note }), "v2");
  const weeks = must(await admin.from("workout_weeks").select("*").eq("version_id", v1.id).order("week_index"), "Wochen");
  for (const w of weeks) {
    const wid = randomUUID();
    must(await admin.from("workout_weeks").insert({ ...w, id: wid, version_id: v2 }), "Woche");
    const days = must(await admin.from("workout_days").select("*").eq("week_id", w.id).order("day_index"), "Tage");
    for (const [di, d] of days.entries()) {
      const did = randomUUID();
      must(await admin.from("workout_days").insert({ ...d, id: did, week_id: wid }), "Tag");
      const rows = must(await admin.from("workout_exercises").select("*").eq("day_id", d.id).order("sort_order"), "Übungen");
      const copy = rows.map((r) => {
        const n = { ...r, id: randomUUID(), day_id: did };
        if (r.exercise_id === ex["overhead-press"]) Object.assign(n, { exercise_id: ex["romanian-deadlift"], weight_kg: 40, reps_min: 8, reps_max: 10 });
        if (r.exercise_id === ex["back-squat"] && di === 0) n.sets = (r.sets ?? 3) + 1;
        return n;
      });
      if (di === 0) copy.push({ ...rows[0], id: randomUUID(), day_id: did, exercise_id: ex["hip-thrust"], sort_order: rows.length, sets: 3, reps_min: 10, reps_max: 12, weight_kg: 40, notes: null, group_key: null });
      if (copy.length) must(await admin.from("workout_exercises").insert(copy), "Übungen kopieren");
    }
  }
  must(await admin.from("workout_program_versions").update({ status: "superseded" }).eq("id", v1.id), "v1 abgelöst");
  must(await admin.from("workout_program_versions").update({ status: "published", effective_from: iso(Date.now() - 2 * DAY), published_at: new Date(Date.now() - 2 * DAY).toISOString() }).eq("id", v2), "v2 veröffentlicht");
}

export async function seedCoachTools(admin, { org, clientId, coachUserId, today, locale = "de" }) {
  const t = T[locale] ?? T.de;
  await admin.from("client_questions").delete().eq("client_id", clientId);
  const q = [
    { body: t.q[0], topic: "nutrition", ago: 6 },
    { body: t.q[1], topic: "health", ago: 1 },
    { body: t.q[2], topic: "training", ago: 0 },
  ];
  const ids = [];
  for (const x of q) {
    const id = randomUUID(); ids.push(id);
    must(await admin.from("client_questions").insert({ id, organization_id: org, client_id: clientId, body: x.body, topic: x.topic, created_at: new Date(Date.now() - x.ago * DAY).toISOString() }), "Frage");
  }
  must(await admin.from("client_questions").update({ status: "answered", answer: t.a }).eq("id", ids[0]), "Antwort");
  await admin.from("client_memories").delete().eq("client_id", clientId);
  must(await admin.from("client_memories").insert([
    { organization_id: org, client_id: clientId, body: t.m[0], remind_on: today, created_by: coachUserId },
    { organization_id: org, client_id: clientId, body: t.m[1], remind_on: null, created_by: coachUserId },
    { organization_id: org, client_id: clientId, body: t.m[2], remind_on: iso(Date.now() + 12 * DAY), created_by: coachUserId },
  ]), "Gedächtnis");
  must(await admin.from("messaging_settings").upsert({ organization_id: org, reply_promise_hours: 12 }, { onConflict: "organization_id" }), "Antwortzeit");
  await planVersion2(admin, { org, clientId, coachUserId, t });
}
