#!/usr/bin/env node
// Präsentations-Demo Selbst-Tracker (fiktive Daten): Konto „Max Muster“ mit persönlichem Bereich (Premium ohne Stripe),
// Trainingsplan + 6 Wochen Einheiten, Ernährungstagebuch, Gewicht/Taille, Gewohnheiten, Tagescheck.
//   node scripts/demo/demo-self-tracker-seed.mjs            legt die Demo neu an (bestehende wird vorher entfernt)
//   node scripts/demo/demo-self-tracker-seed.mjs --remove   entfernt sie
// Benötigt: DEMO_PASSWORD, SB_MGMT_TOKEN + SB_REF (Management-API).
// Das Konto trägt app_metadata.demo = true; der Demo-Link (/admin/demo, Rolle „Selbst-Tracker“) findet es automatisch.
import { randomUUID } from "node:crypto";
import { mgmtSql, sqlClient, lit } from "./lib/mgmt-sql-client.mjs";

const PASSWORD = process.env.DEMO_PASSWORD;
const EMAIL = "demo-selbst@a-i-1.de";
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };
if (!process.env.SB_REF || !process.env.SB_MGMT_TOKEN) fail("SB_REF und SB_MGMT_TOKEN werden benötigt");
const rawSql = mgmtSql(process.env.SB_REF, process.env.SB_MGMT_TOKEN);
const sql = async (q) => { try { return await rawSql(q); } catch (e) { fail(`SQL: ${e.message}`); } };
const admin = sqlClient(rawSql);
const must = (res, what) => { if (res.error) fail(`${what}: ${res.error.message}`); return res.data; };
const day = (o) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + o); return d.toISOString().slice(0, 10); };
const at = (o, h = 9, m = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + o); d.setUTCHours(h, m, 0, 0); return d.toISOString(); };
const plus = (iso, min) => new Date(Date.parse(iso) + min * 60_000).toISOString();

async function removeDemo() {
  const users = await sql(`select id from auth.users where email = ${lit(EMAIL)}`);
  for (const u of users) {
    const orgs = must(await admin.from("organizations").select("id, is_demo, kind").eq("created_by", u.id), "Bereich suchen");
    for (const o of orgs) {
      if (!o.is_demo || o.kind !== "personal") fail("Bereich des Demo-Kontos ist nicht als Demo markiert – abgebrochen");
      must(await admin.from("organizations").delete().eq("id", o.id), "Bereich löschen");
    }
  }
  const del = await sql(`delete from auth.users where email = ${lit(EMAIL)} returning id`);
  console.log(`Alte Selbst-Tracker-Demo entfernt (${del.length} Konto)`);
}

async function seed() {
  if (!PASSWORD || PASSWORD.length < 12) fail("DEMO_PASSWORD fehlt");
  await removeDemo();

  // ---------- Konto + persönlicher Bereich ----------
  const id = randomUUID();
  await sql(`
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
    values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', ${lit(EMAIL)}, extensions.crypt(${lit(PASSWORD)}, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"],"demo":true}', ${lit(JSON.stringify({ full_name: "Max Muster", email_verified: true }))}::jsonb, now() - interval '50 days', now(), '', '', '', '', '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values ('${id}', '${id}', ${lit(JSON.stringify({ sub: id, email: EMAIL, email_verified: true, phone_verified: false }))}::jsonb, 'email', now(), now(), now());`);
  must(await admin.from("profiles").update({ full_name: "Max Muster", display_name: "Max", account_type: "self", is_adult_confirmed: true }).eq("id", id), "Profil");
  const me = sqlClient(rawSql, id);
  const org = must(await me.rpc("create_personal_workspace"), "Persönlicher Bereich");
  must(await admin.from("organizations").update({ is_demo: true }).eq("id", org), "Demo-Kennzeichen");
  const client = must(await admin.from("clients").select("id").eq("organization_id", org).eq("user_id", id).single(), "Eigene Akte").id;
  must(await admin.from("clients").update({ is_demo: true, coaching_start: day(-49), goals: "Fitter werden, 4 kg abnehmen, 3× pro Woche Krafttraining" }).eq("id", client), "Akte");
  // Premium ohne Stripe (wie admin_grant_plan), mit Audit-Eintrag
  await sql(`
    insert into public.subscriptions (organization_id, plan_id, status, interval, manual_grant, manual_until, manual_note, trial_end, current_period_end, cancel_at_period_end, canceled_at, stripe_event_created)
    values ('${org}', (select id from public.subscription_plans where key = 'consumer_premium'), 'active', null, true, null, 'Demo-Konto für Präsentationen (fiktive Daten)', null, null, false, null, now())
    on conflict (organization_id) do update set plan_id = excluded.plan_id, status = 'active', interval = null, manual_grant = true, manual_until = null,
      manual_note = excluded.manual_note, trial_end = null, current_period_end = null, cancel_at_period_end = false, canceled_at = null, stripe_event_created = now();
    insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
    values ('${org}', null, 'billing.plan_granted', 'subscription', '${org}', '{"reason":"Demo-Konto für Präsentationen","plan":"consumer_premium","until":null}');`);

  // ---------- Training: eigener Plan + 6 Wochen Einheiten ----------
  const slugs = ["back-squat", "bench-press", "deadlift", "romanian-deadlift", "pull-up", "lat-pulldown", "seated-cable-row", "overhead-press", "hip-thrust", "plank"];
  const exRows = must(await admin.from("exercises").select("id, slug, name_de").is("organization_id", null).in("slug", slugs), "Übungen");
  const ex = Object.fromEntries(exRows.map((e) => [e.slug, e.id])); const exName = Object.fromEntries(exRows.map((e) => [e.slug, e.name_de]));
  const program = randomUUID(), version = randomUUID(), week = randomUUID();
  must(await admin.from("workout_programs").insert({ id: program, organization_id: org, name: "Ganzkörper 3×", description: "Mein Plan: drei Ganzkörper-Einheiten pro Woche.", goal: "Kraft & Fitness", created_by: id }), "Programm");
  must(await admin.from("workout_program_versions").insert({ id: version, program_id: program, organization_id: org, version: 1, status: "draft", created_by: id }), "Version");
  must(await admin.from("workout_weeks").insert({ id: week, version_id: version, organization_id: org, week_index: 0, label: "Standardwoche" }), "Woche");
  const days = [
    { idx: 0, name: "Ganzkörper A", list: [["back-squat", 3, 8, 10, 70], ["bench-press", 3, 8, 10, 60], ["seated-cable-row", 3, 10, 12, 50], ["plank", 3, 1, 1, null]] },
    { idx: 2, name: "Ganzkörper B", list: [["deadlift", 3, 5, 6, 90], ["overhead-press", 3, 8, 10, 37.5], ["lat-pulldown", 3, 10, 12, 55]] },
    { idx: 4, name: "Ganzkörper C", list: [["romanian-deadlift", 3, 8, 10, 70], ["hip-thrust", 3, 10, 12, 80], ["pull-up", 3, 5, 8, null], ["bench-press", 3, 8, 10, 60]] },
  ].map((d) => ({ ...d, list: d.list.filter(([s]) => ex[s]) }));
  const planned = [];
  for (const d of days) {
    const dayId = randomUUID();
    must(await admin.from("workout_days").insert({ id: dayId, week_id: week, organization_id: org, day_index: d.idx, name: d.name }), "Trainingstag");
    for (const [i, [slug, sets, min, max, kg]] of d.list.entries()) {
      const weId = randomUUID();
      must(await admin.from("workout_exercises").insert({ id: weId, day_id: dayId, organization_id: org, exercise_id: ex[slug], sort_order: i, sets, reps_min: min, reps_max: max, weight_kg: kg, rest_seconds: slug === "plank" ? 60 : 120 }), "Planübung");
      planned.push({ dayId, dayName: d.name, weId, slug, sets, reps: max, kg });
    }
  }
  must(await admin.from("workout_program_versions").update({ status: "published", published_at: at(-49), effective_from: day(-49) }).eq("id", version), "Veröffentlichen");
  const assignment = randomUUID();
  must(await admin.from("program_assignments").insert({ id: assignment, organization_id: org, program_id: program, client_id: client, start_date: day(-49), repeat: true, assigned_by: id }), "Planzuweisung");
  for (let w = 6; w >= 0; w--) {
    for (const [k, d] of days.entries()) {
      const offset = -7 * w + d.idx - 6;
      if (offset > -1) continue;
      if (w === 3 && k === 2) continue; // realistische Lücke
      const sessionId = randomUUID(); const startedAt = at(offset, 17, 15); const prog = 6 - w;
      must(await admin.from("workout_sessions").insert({ id: sessionId, organization_id: org, client_id: client, assignment_id: assignment, workout_day_id: planned.find((p) => p.dayName === d.name).dayId,
        title: d.name, status: "completed", started_at: startedAt, finished_at: plus(startedAt, 52 + k * 4), perceived_exertion: 7 + (w % 2), logged_by: id }), "Einheit");
      const sets = [];
      for (const [order, p] of planned.filter((x) => x.dayName === d.name).entries()) {
        const base = p.kg === null ? null : Math.round((p.kg * 0.85 + prog * (p.kg >= 60 ? 2.5 : 1)) * 2) / 2;
        for (let s = 0; s < p.sets; s++) {
          sets.push({ id: randomUUID(), session_id: sessionId, organization_id: org, client_id: client, exercise_id: ex[p.slug], exercise_name: exName[p.slug], planned_exercise_id: p.weId,
            exercise_order: order, set_index: s, weight_kg: base, reps: p.slug === "plank" ? null : p.slug === "pull-up" ? Math.min(4 + Math.floor(prog / 2), 8) : Math.max(p.reps - 1 - (s === p.sets - 1 ? 1 : 0), 3),
            duration_seconds: p.slug === "plank" ? 45 + prog * 5 : null, rpe: 7 + (s === p.sets - 1 ? 1 : 0), completed: true, completed_at: plus(startedAt, 5 + order * 12 + s * 3) });
        }
      }
      must(await admin.from("workout_sets").insert(sets), "Sätze");
    }
  }
  must(await admin.from("activities").insert([-18, -11, -4].map((o) => ({ id: randomUUID(), organization_id: org, client_id: client, activity_type: "running", status: "completed", performed_on: day(o),
    duration_min: 30, distance_km: 5.2, avg_heart_rate: 148, rpe: 6, created_by: id }))), "Aktivitäten");

  // ---------- Ernährung: eigene Lebensmittel + Tagebuch ----------
  const foodsDef = [["Haferflocken", 372, 13.5, 58.7, 7, 10], ["Skyr natur", 63, 11, 4, 0.2, 0], ["Banane", 93, 1.1, 20, 0.3, 1.7], ["Hähnchenbrust", 110, 23, 0, 1.5, 0],
    ["Basmatireis (gekocht)", 130, 2.7, 28, 0.3, 0.4], ["Brokkoli", 35, 3.8, 2.7, 0.4, 3], ["Vollkornbrot", 220, 8, 38, 2, 7], ["Eier", 155, 13, 1.1, 11, 0],
    ["Lachsfilet", 200, 20, 0, 13, 0], ["Kartoffeln (gekocht)", 77, 2, 16, 0.1, 1.8], ["Mandeln", 589, 21, 7, 52, 12], ["Apfel", 54, 0.3, 12, 0.2, 2.3]];
  const foods = Object.fromEntries(foodsDef.map(([name, kcal, p, c, f, fib]) => [name, { id: randomUUID(), kcal, p, c, f, fib }]));
  must(await admin.from("foods").insert(Object.entries(foods).map(([name, x]) => ({ id: x.id, organization_id: org, name, unit: "g", kcal: x.kcal, protein_g: x.p, carbs_g: x.c, fat_g: x.f, fiber_g: x.fib, source: "custom", created_by: id }))), "Lebensmittel");
  const menu = [
    ["breakfast", [["Haferflocken", 70], ["Skyr natur", 250], ["Banane", 120]]],
    ["lunch", [["Hähnchenbrust", 180], ["Basmatireis (gekocht)", 220], ["Brokkoli", 200]]],
    ["snack", [["Apfel", 150], ["Mandeln", 20]]],
    ["dinner", [["Vollkornbrot", 100], ["Eier", 120]]],
  ];
  const altDinner = [["Lachsfilet", 150], ["Kartoffeln (gekocht)", 250], ["Brokkoli", 150]];
  const logs = [], water = [], checks = [];
  for (let o = -13; o <= 0; o++) {
    for (const [slot, items] of menu) {
      if (o === 0 && slot !== "breakfast") continue;
      if (o === -6 && slot === "snack") continue;
      for (const [n, a] of slot === "dinner" && o % 2 === 0 ? altDinner : items) {
        const f = foods[n]; const amt = Math.round(a * (o % 4 === 0 ? 1.1 : 1));
        logs.push({ id: randomUUID(), organization_id: org, client_id: client, log_date: day(o), slot, food_id: f.id, name: n, amount: amt, unit: "g",
          kcal: Math.round(f.kcal * amt / 100), protein_g: +(f.p * amt / 100).toFixed(1), carbs_g: +(f.c * amt / 100).toFixed(1), fat_g: +(f.f * amt / 100).toFixed(1), fiber_g: +(f.fib * amt / 100).toFixed(1) });
      }
    }
    water.push({ client_id: client, organization_id: org, log_date: day(o), ml: o === 0 ? 500 : 2000 + ((o * 37) % 5) * 150 });
    if (o < 0) checks.push({ organization_id: org, client_id: client, log_date: day(o), mood: 3 + ((o * 7) % 3 === 0 ? 1 : 0), energy: 3 + (o % 2 === 0 ? 1 : 0), sleep: 3 + ((o * 5) % 3 === 0 ? 1 : 0) });
  }
  must(await admin.from("nutrition_logs").insert(logs), "Ernährungstagebuch");
  must(await admin.from("water_logs").insert(water), "Wasser");
  must(await admin.from("daily_checks").insert(checks), "Tagescheck");

  // ---------- Fortschritt + Gewohnheiten ----------
  const meas = [];
  for (let w = 7; w >= 0; w--) {
    meas.push({ id: randomUUID(), organization_id: org, client_id: client, metric_key: "weight", measured_on: day(-7 * w - 1), value: +(86.4 - (7 - w) * 0.45 + (w % 3 === 0 ? 0.2 : 0)).toFixed(1), created_by: id });
    if (w % 2 === 0) meas.push({ id: randomUUID(), organization_id: org, client_id: client, metric_key: "waist", measured_on: day(-7 * w - 1), value: +(94 - (7 - w) * 0.5).toFixed(1), created_by: id });
  }
  must(await admin.from("body_measurements").insert(meas), "Messwerte");
  must(await admin.from("goals").insert({ organization_id: org, client_id: client, metric_key: "weight", start_value: 86.4, target_value: 82, start_date: day(-50), target_date: day(40), status: "active", created_by: id }), "Ziel");
  const habits = [
    { id: randomUUID(), title: "8.000 Schritte", kind: "count", target_value: 8000, unit: "Schritte" },
    { id: randomUUID(), title: "Kein Zucker nach 20 Uhr", kind: "check" },
  ];
  must(await admin.from("habits").insert(habits.map((h) => ({ ...h, target_value: h.target_value ?? null, unit: h.unit ?? null, organization_id: org, client_id: client, start_date: day(-35), created_by: id }))), "Gewohnheiten");
  const hl = [];
  for (let i = 35; i >= 1; i--) {
    if (i % 6 !== 0) hl.push({ habit_id: habits[0].id, log_date: day(-i), organization_id: org, client_id: client, value: 6500 + ((i * 1373) % 5000) });
    if (i % 4 !== 2) hl.push({ habit_id: habits[1].id, log_date: day(-i), organization_id: org, client_id: client, value: 1 });
  }
  must(await admin.from("habit_logs").insert(hl), "Gewohnheitseinträge");
  await admin.from("clients").update({ last_activity_at: at(0, 7) }).eq("id", client);
  console.log(JSON.stringify({ org, self: EMAIL }));
}

if (process.argv.includes("--remove")) await removeDemo(); else await seed();
