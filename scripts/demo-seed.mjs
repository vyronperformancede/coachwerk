#!/usr/bin/env node
// Demo-Umgebung mit ausschließlich fiktiven Daten (Spezifikation §43).
//
//   pnpm demo:seed            legt die Demo-Organisation an (bestehende Demo wird vorher entfernt)
//   pnpm demo:seed --remove   entfernt Demo-Organisation und Demo-Konten
//
// Schutz: läuft nur gegen einen lokalen Supabase-Stack. Für eine Staging-/Vorschau-Datenbank zusätzlich
// `DEMO_SEED_ALLOW_REMOTE=true` setzen und `--allow-remote` übergeben. Nie gegen Produktion ausführen.
// Demo-Organisationen sind mit `is_demo` markiert und fließen nicht in Plattform-Kennzahlen ein.
// Es werden keine Lebensmittel oder Nährwerte erzeugt (nur vom Coach gesetzte Tagesziele).
import { existsSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DOMAIN = "demo.coachwerk.invalid";
const SLUG = "demo-coaching";

function fail(msg) { console.error(`✗ ${msg}`); process.exit(1); }
if (!URL_ || !ANON || !SERVICE) fail("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY werden benötigt.");
const host = new URL(URL_).hostname;
const local = host === "127.0.0.1" || host === "localhost";
if (!local && !(process.argv.includes("--allow-remote") && process.env.DEMO_SEED_ALLOW_REMOTE === "true")) {
  fail(`Ziel ${host} ist nicht lokal. Demo-Daten nur in lokalen oder Staging-Datenbanken (siehe Kopfkommentar).`);
}
if (process.env.NODE_ENV === "production") fail("NODE_ENV=production – abgebrochen.");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const must = (res, what) => { if (res.error) fail(`${what}: ${res.error.message}`); return res.data; };

const day = (offset) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const at = (offsetDays, hour = 9) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offsetDays); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };

async function removeDemo() {
  const orgs = must(await admin.from("organizations").select("id").eq("slug", SLUG).eq("is_demo", true), "Demo-Organisation suchen");
  for (const o of orgs) must(await admin.from("organizations").delete().eq("id", o.id), "Demo-Organisation löschen");
  let removed = 0;
  for (let page = 1; ; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const users = data?.users ?? [];
    for (const u of users.filter((x) => x.email?.endsWith(`@${DOMAIN}`))) { await admin.auth.admin.deleteUser(u.id); removed++; }
    if (users.length < 200) break;
  }
  console.log(`Demo entfernt (${orgs.length} Organisation, ${removed} Konten).`);
}

async function user(local, fullName, password) {
  const email = `${local}@${DOMAIN}`;
  const created = must(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } }), `Konto ${email}`);
  const client = createClient(URL_, ANON, opts);
  must(await client.auth.signInWithPassword({ email, password }), `Anmeldung ${email}`);
  return { id: created.user.id, email, client };
}

async function seed() {
  await removeDemo();
  const password = `Demo-${randomBytes(9).toString("base64url")}`;

  // Coach und Organisation
  const coach = await user("coach", "Alex Demo", password);
  const org = must(await coach.client.rpc("create_organization", { p_name: "Demo Coaching", p_slug: SLUG, p_focus: ["online", "strength"] }), "Organisation");
  must(await admin.from("organizations").update({ is_demo: true }).eq("id", org), "Demo-Markierung");
  const ownerMember = must(await admin.from("organization_members").select("id").eq("organization_id", org).eq("user_id", coach.id).single(), "Mitgliedschaft");

  // Kunden (fiktiv); drei mit Konto in der Kunden-App
  const people = [
    { first: "Lena", last: "Muster", status: "active", account: "kundin1", goals: "Kraft aufbauen, 3× pro Woche trainieren", exp: "intermediate", tags: ["Online", "Kraft"], start: -60 },
    { first: "Tom", last: "Beispiel", status: "active", account: "kunde2", goals: "Fitter werden und Routine finden", exp: "beginner", tags: ["Online"], start: -30 },
    { first: "Sara", last: "Probe", status: "onboarding", account: "kundin3", goals: "Wiedereinstieg nach Pause", exp: "intermediate", tags: ["Personal Training"], start: -3 },
    { first: "Jonas", last: "Test", status: "paused", account: null, goals: "Laufleistung verbessern", exp: "advanced", tags: ["Ausdauer"], start: -120 },
    { first: "Mia", last: "Fiktiv", status: "invited", account: null, goals: "", exp: null, tags: [], start: null },
  ];
  const clients = [];
  for (const p of people) {
    const acc = p.account ? await user(p.account, `${p.first} ${p.last}`, password) : null;
    const id = randomUUID();
    must(await admin.from("clients").insert({
      id, organization_id: org, user_id: acc?.id ?? null, status: p.status, first_name: p.first, last_name: p.last,
      email: `${p.account ?? p.first.toLowerCase()}@${DOMAIN}`, goals: p.goals || null, training_experience: p.exp, tags: p.tags,
      coaching_start: p.start === null ? null : day(p.start), coaching_end: p.start === null ? null : day(p.start + 180),
      is_demo: true, created_by: coach.id,
    }), `Kunde ${p.first}`);
    if (acc) must(await admin.from("organization_members").insert({ organization_id: org, user_id: acc.id, role: "client" }), "Kunden-Mitgliedschaft");
    must(await admin.from("coach_client_assignments").insert({ organization_id: org, client_id: id, member_id: ownerMember.id }), "Zuordnung");
    clients.push({ ...p, id, acc });
  }
  const [lena, tom] = clients;

  // Trainingsplan aus der Basisbibliothek
  const ex = Object.fromEntries((must(await admin.from("exercises").select("id, slug").is("organization_id", null)
    .in("slug", ["back-squat", "bench-press", "deadlift", "pull-up", "seated-cable-row", "overhead-press"]), "Übungen")).map((e) => [e.slug, e.id]));
  const program = randomUUID(), version = randomUUID(), week = randomUUID();
  must(await admin.from("workout_programs").insert({ id: program, organization_id: org, name: "Ganzkörper 3× pro Woche", description: "Demo-Plan mit Grundübungen.", goal: "Kraft", created_by: coach.id }), "Programm");
  must(await admin.from("workout_program_versions").insert({ id: version, program_id: program, organization_id: org, version: 1, status: "draft", created_by: coach.id }), "Version");
  must(await admin.from("workout_weeks").insert({ id: week, version_id: version, organization_id: org, week_index: 0, label: "Grundwoche" }), "Woche");
  const days = [
    { idx: 0, name: "Tag A", list: [["back-squat", 4, 6, 8, 60], ["bench-press", 4, 6, 8, 50], ["seated-cable-row", 3, 10, 12, 40]] },
    { idx: 2, name: "Tag B", list: [["deadlift", 3, 5, 5, 80], ["overhead-press", 3, 8, 10, 30], ["pull-up", 3, 6, 10, null]] },
    { idx: 4, name: "Tag C", list: [["back-squat", 3, 8, 10, 55], ["bench-press", 3, 8, 10, 45], ["pull-up", 3, 6, 10, null]] },
  ];
  const planned = [];
  for (const d of days) {
    const dayId = randomUUID();
    must(await admin.from("workout_days").insert({ id: dayId, week_id: week, organization_id: org, day_index: d.idx, name: d.name }), "Trainingstag");
    for (const [i, [slug, sets, min, max, kg]] of d.list.entries()) {
      const weId = randomUUID();
      must(await admin.from("workout_exercises").insert({ id: weId, day_id: dayId, organization_id: org, exercise_id: ex[slug], sort_order: i, sets, reps_min: min, reps_max: max, weight_kg: kg, rest_seconds: 120 }), "Planübung");
      planned.push({ dayId, dayName: d.name, weId, slug, sets, reps: max, kg });
    }
  }
  must(await admin.from("workout_program_versions").update({ status: "published", published_at: at(-56), effective_from: day(-56) }).eq("id", version), "Veröffentlichen");
  const assignments = {};
  for (const c of [lena, tom]) {
    const a = randomUUID();
    must(await admin.from("program_assignments").insert({ id: a, organization_id: org, program_id: program, client_id: c.id, start_date: day(c === lena ? -56 : -28), repeat: true, assigned_by: coach.id }), "Planzuweisung");
    assignments[c.id] = a;
  }

  // Trainingshistorie (Lena: 8 Wochen, Tom: 4 Wochen), leichte Steigerung
  const names = Object.fromEntries((must(await admin.from("exercises").select("id, name_de").in("id", Object.values(ex)), "Namen")).map((e) => [e.id, e.name_de]));
  for (const [c, weeks] of [[lena, 8], [tom, 4]]) {
    for (let w = weeks; w >= 1; w--) {
      for (const [k, d] of days.entries()) {
        if (c === tom && k === 2) continue;
        const sessionId = randomUUID();
        const startedAt = at(-7 * w + d.idx, 17);
        must(await admin.from("workout_sessions").insert({
          id: sessionId, organization_id: org, client_id: c.id, assignment_id: assignments[c.id], workout_day_id: planned.find((p) => p.dayName === d.name).dayId,
          title: d.name, status: "completed", started_at: startedAt, finished_at: new Date(Date.parse(startedAt) + 55 * 60_000).toISOString(), perceived_exertion: 7,
        }), "Trainingseinheit");
        const sets = [];
        for (const [order, p] of planned.filter((x) => x.dayName === d.name).entries()) {
          const base = p.kg === null ? null : Math.round((p.kg * (c === tom ? 0.7 : 1) + (weeks - w) * 2.5) * 2) / 2;
          for (let s = 0; s < p.sets; s++) {
            sets.push({ id: randomUUID(), session_id: sessionId, organization_id: org, client_id: c.id, exercise_id: ex[p.slug], exercise_name: names[ex[p.slug]],
              planned_exercise_id: p.weId, exercise_order: order, set_index: s, weight_kg: base, reps: p.reps - (s === p.sets - 1 ? 1 : 0), rpe: 7 + (s === p.sets - 1 ? 1 : 0),
              completed: true, completed_at: startedAt });
          }
        }
        must(await admin.from("workout_sets").insert(sets), "Sätze");
      }
    }
  }

  // Ernährungsplan: nur vom Coach gesetzte Tagesziele, keine Lebensmitteldaten
  const nPlan = randomUUID(), nVersion = randomUUID();
  must(await admin.from("nutrition_plans").insert({ id: nPlan, organization_id: org, name: "Ziele Trainings-/Ruhetag", description: "Demo-Plan mit Makrozielen.", created_by: coach.id }), "Ernährungsplan");
  must(await admin.from("nutrition_plan_versions").insert({ id: nVersion, plan_id: nPlan, organization_id: org, version: 1, created_by: coach.id }), "Ernährungsversion");
  must(await admin.from("nutrition_days").insert([
    { version_id: nVersion, organization_id: org, sort_order: 0, name: "Trainingstag", kind: "training", kcal_target: 2400, protein_target_g: 150, carbs_target_g: 280, fat_target_g: 75, water_target_ml: 3000 },
    { version_id: nVersion, organization_id: org, sort_order: 1, name: "Ruhetag", kind: "rest", kcal_target: 2100, protein_target_g: 150, carbs_target_g: 200, fat_target_g: 75, water_target_ml: 2500 },
  ]), "Ernährungstage");
  must(await admin.from("nutrition_plan_versions").update({ status: "published", published_at: at(-30), effective_from: day(-30) }).eq("id", nVersion), "Ernährungsplan veröffentlichen");
  must(await admin.from("nutrition_assignments").insert({ organization_id: org, plan_id: nPlan, client_id: lena.id, start_date: day(-30), assigned_by: coach.id }), "Ernährungszuweisung");

  // Körpergewicht (8 Wochen)
  const weights = [];
  for (let w = 8; w >= 0; w--) {
    weights.push({ id: randomUUID(), organization_id: org, client_id: lena.id, metric_key: "weight", measured_on: day(-7 * w), value: 68 + w * 0.3, created_by: lena.acc.id });
    if (w <= 4) weights.push({ id: randomUUID(), organization_id: org, client_id: tom.id, metric_key: "weight", measured_on: day(-7 * w), value: 92 - (4 - w) * 0.6, created_by: tom.acc.id });
  }
  must(await admin.from("body_measurements").insert(weights), "Messwerte");

  // Check-ins über die regulären Funktionen (Vorlage, Anforderung, Einreichung, Feedback)
  const questions = [
    { key: "energy", kind: "scale", label: "Energielevel", required: true, config: { min: 1, max: 10 } },
    { key: "sleep", kind: "scale", label: "Schlafqualität", required: true, config: { min: 1, max: 10 } },
    { key: "plan", kind: "yes_no", label: "Trainingsplan umgesetzt?", required: false },
    { key: "notes", kind: "long_text", label: "Wie lief die Woche?" },
  ];
  const template = must(await coach.client.rpc("save_checkin_template", { p_org: org, p_template: null, p_name: "Wöchentlicher Check-in", p_description: "Demo-Vorlage", p_questions: questions }), "Check-in-Vorlage");
  for (const [w, final] of [[3, "completed"], [2, "completed"], [1, "submitted"], [0, "open"]]) {
    const id = must(await coach.client.rpc("request_checkin", { p_client: lena.id, p_template: template, p_due: day(-7 * w) }), "Check-in anfordern");
    if (final === "open") continue;
    must(await lena.acc.client.rpc("submit_checkin", { p_checkin: id, p_answers: { energy: 6 + (3 - w), sleep: 7, plan: true, notes: "Training lief gut, Schlaf war in Ordnung." }, p_note: "", p_call_requested: false, p_final: true }), "Check-in einreichen");
    if (final === "completed") {
      must(await coach.client.from("checkin_feedback").insert({ organization_id: org, checkin_id: id, client_id: lena.id, author_id: coach.id, body: "Starke Woche – weiter so. Nächste Woche +2,5 kg bei den Kniebeugen." }), "Feedback");
      must(await coach.client.from("checkins").update({ status: "completed" }).eq("id", id), "Check-in abschließen");
    }
  }

  // Gewohnheit mit Einträgen
  const habit = randomUUID();
  must(await admin.from("habits").insert({ id: habit, organization_id: org, client_id: lena.id, title: "10.000 Schritte", kind: "count", target_value: 10000, unit: "Schritte", start_date: day(-14), created_by: coach.id }), "Gewohnheit");
  const logs = [];
  for (let i = 14; i >= 1; i--) if (i % 3 !== 0) logs.push({ habit_id: habit, log_date: day(-i), organization_id: org, client_id: lena.id, value: 8000 + (i % 4) * 1000 });
  must(await admin.from("habit_logs").insert(logs), "Gewohnheitseinträge");

  // Aufgaben und Termine
  // Bei Sammel-Inserts immer alle Spalten angeben (fehlende werden sonst NULL)
  const task = (title, client, due, extra = {}) => ({ organization_id: org, created_by: coach.id, assignee_user_id: coach.id, audience: "team", priority: "normal", title, client_id: client, due_at: due, ...extra });
  must(await admin.from("tasks").insert([
    task("Plan für Sara erstellen", clients[2].id, at(2), { priority: "high" }),
    task("Check-in von Lena prüfen", lena.id, at(0)),
    task("Rückmeldung an Jonas wegen Pause", clients[3].id, at(-1)),
    task("Fortschrittsbilder hochladen", lena.id, at(3), { audience: "client", assignee_user_id: null }),
  ]), "Aufgaben");
  must(await admin.from("appointments").insert([
    { organization_id: org, kind: "coaching_call", title: "Monatsgespräch", host_user_id: coach.id, client_id: lena.id, starts_at: at(2, 16), ends_at: new Date(Date.parse(at(2, 16)) + 30 * 60_000).toISOString(), location: "video", location_detail: null },
    { organization_id: org, kind: "training", title: "Technik-Session", host_user_id: coach.id, client_id: tom.id, starts_at: at(4, 8), ends_at: new Date(Date.parse(at(4, 8)) + 60 * 60_000).toISOString(), location: "in_person", location_detail: "Studio (fiktiv)" },
  ]), "Termine");

  // Nachrichten
  for (const [c, lines] of [[lena, ["Hi Lena, dein Feedback zum Check-in ist online.", "Danke! Die Kniebeugen fühlen sich schon leichter an."]], [tom, ["Willkommen, Tom! Bei Fragen zum Plan einfach schreiben.", "Danke, ich lege morgen los."]]]) {
    const conv = must(await coach.client.rpc("ensure_direct_conversation", { p_client: c.id }), "Unterhaltung");
    must(await coach.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: coach.id, body: lines[0] }), "Nachricht Coach");
    must(await c.acc.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: c.acc.id, body: lines[1] }), "Nachricht Kunde");
  }

  console.log("\nDemo-Umgebung angelegt (fiktive Daten, Organisation „Demo Coaching“).");
  console.log(`Coach:  coach@${DOMAIN}`);
  console.log(`Kunden: kundin1@${DOMAIN}, kunde2@${DOMAIN}, kundin3@${DOMAIN}`);
  console.log(`Passwort (für alle, nur diese Ausgabe): ${password}`);
  console.log("Abo: Testphase der Organisation (wird beim Anlegen automatisch gestartet).");
}

if (process.argv.includes("--remove")) await removeDemo(); else await seed();
