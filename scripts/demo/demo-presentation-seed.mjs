#!/usr/bin/env node
// Präsentations-Demo (fiktive Daten): 1 Coach-Organisation „Demo Coaching A-I-1“ (Business ohne Stripe) + 1 Kundin mit App-Zugang.
//   node scripts/demo-presentation-seed.mjs            legt die Demo neu an (bestehende Demo wird vorher entfernt)
//   node scripts/demo-presentation-seed.mjs --remove   entfernt sie
// Benötigt: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DEMO_PASSWORD,
//           SB_MGMT_TOKEN + SB_REF (Management-API für die Tarifvergabe ohne Stripe).
import { randomUUID } from "node:crypto";
import { mgmtSql, sqlClient, lit } from "./lib/mgmt-sql-client.mjs";

const PASSWORD = process.env.DEMO_PASSWORD;
const SLUG = "demo-coaching-a-i-1";
const COACH_EMAIL = "demo-coach@a-i-1.de", CLIENT_EMAIL = "demo-kunde@a-i-1.de";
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
  const orgs = must(await admin.from("organizations").select("id, is_demo").eq("slug", SLUG), "Org suchen");
  for (const o of orgs) { if (!o.is_demo) fail("Org mit Demo-Slug ist nicht als Demo markiert – abgebrochen"); must(await admin.from("organizations").delete().eq("id", o.id), "Org löschen"); }
  const del = await sql(`delete from auth.users where email in (${lit(COACH_EMAIL)}, ${lit(CLIENT_EMAIL)}) returning id`);
  const n = del.length;
  console.log(`Alte Demo entfernt (${orgs.length} Org, ${n} Konten)`);
}

async function user(email, fullName) {
  const id = randomUUID();
  await sql(`
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
    values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', ${lit(email)}, extensions.crypt(${lit(PASSWORD)}, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"],"demo":true}', ${lit(JSON.stringify({ full_name: fullName, email_verified: true }))}::jsonb, now(), now(), '', '', '', '', '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values ('${id}', '${id}', ${lit(JSON.stringify({ sub: id, email, email_verified: true, phone_verified: false }))}::jsonb, 'email', now(), now(), now());`);
  return { id, email, client: sqlClient(rawSql, id) };
}

async function seed() {
  if (!PASSWORD || PASSWORD.length < 12) fail("DEMO_PASSWORD fehlt");
  await removeDemo();

  // ---------- Coach, Organisation, Tarif ----------
  const coach = await user(COACH_EMAIL, "Alex Demo");
  const org = must(await coach.client.rpc("create_organization", { p_name: "Demo Coaching A-I-1", p_slug: SLUG, p_focus: ["online", "strength"] }), "Organisation");
  must(await admin.from("organizations").update({
    is_demo: true, legal_name: "Demo Coaching A-I-1 (fiktiv)", address_line1: "Musterstraße 1", postal_code: "50667", city: "Köln", country: "DE",
    onboarding_completed_at: new Date().toISOString(),
  }).eq("id", org), "Org-Stammdaten");
  must(await admin.from("profiles").update({ full_name: "Alex Demo", display_name: "Alex" }).eq("id", coach.id), "Coach-Profil");
  // Tarif ohne Stripe: entspricht admin_grant_plan (Business, unbefristet) inkl. Audit-Eintrag
  await sql(`
    insert into public.subscriptions (organization_id, plan_id, status, interval, manual_grant, manual_until, manual_note, trial_end, current_period_end, cancel_at_period_end, canceled_at, stripe_event_created)
    values ('${org}', (select id from public.subscription_plans where key = 'business'), 'active', null, true, null, 'Demo-Konto für Präsentationen (fiktive Daten)', null, null, false, null, now())
    on conflict (organization_id) do update set plan_id = excluded.plan_id, status = 'active', interval = null, manual_grant = true, manual_until = null,
      manual_note = excluded.manual_note, trial_end = null, current_period_end = null, cancel_at_period_end = false, canceled_at = null, stripe_event_created = now();
    insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
    values ('${org}', null, 'billing.plan_granted', 'subscription', '${org}', '{"reason":"Demo-Konto für Präsentationen","plan":"business","until":null}');`);
  // Automationen während des Anlegens pausieren (keine E-Mails an Demo-Adressen)
  const autos = must(await admin.from("automations").select("id, enabled").eq("organization_id", org), "Automationen");
  must(await admin.from("automations").update({ enabled: false }).eq("organization_id", org), "Automationen pausieren");
  const ownerMember = must(await admin.from("organization_members").select("id").eq("organization_id", org).eq("user_id", coach.id).single(), "Mitgliedschaft");

  // ---------- Paket, Kundin ----------
  const pkgId = randomUUID();
  must(await admin.from("coaching_packages").insert({ id: pkgId, organization_id: org, name: "Online-Coaching Premium", description: "Individueller Trainings- und Ernährungsplan, wöchentlicher Check-in, Chat-Support.",
    billing: "monthly", price_cents: 14900, currency: "EUR", duration_months: 6, min_term_months: 3, notice_days: 14, auto_renew: true, renewal_months: 1,
    services: ["Trainingsplan", "Ernährungsplan", "Wöchentlicher Check-in", "Chat-Support", "Monatliches Video-Gespräch"], is_active: true }), "Paket");
  must(await admin.from("coaching_packages").insert({ organization_id: org, name: "Starter 8 Wochen", description: "Einstieg mit Trainingsplan und 2 Check-ins pro Monat.",
    billing: "one_time", price_cents: 29900, currency: "EUR", duration_months: 2, services: ["Trainingsplan", "2 Check-ins pro Monat"], is_active: true }), "Paket 2");

  const cu = await user(CLIENT_EMAIL, "Lena Beispiel");
  must(await admin.from("profiles").update({ full_name: "Lena Beispiel", display_name: "Lena", is_adult_confirmed: true }).eq("id", cu.id), "Kundenprofil");
  const lena = randomUUID();
  must(await admin.from("clients").insert({ id: lena, organization_id: org, user_id: cu.id, status: "active", first_name: "Lena", last_name: "Beispiel", email: CLIENT_EMAIL,
    phone: "+49 170 0000000", goals: "5 kg Fett verlieren, Kraft aufbauen (Kniebeuge 80 kg), 3–4× pro Woche trainieren", training_experience: "intermediate",
    tags: ["Online", "Kraft", "Abnehmen"], coaching_start: day(-84), coaching_end: day(98), package_id: pkgId, is_demo: true, created_by: coach.id }), "Kundin");
  must(await admin.from("organization_members").insert({ organization_id: org, user_id: cu.id, role: "client" }), "Kunden-Mitgliedschaft");
  must(await admin.from("coach_client_assignments").insert({ organization_id: org, client_id: lena, member_id: ownerMember.id }), "Zuordnung");
  must(await admin.from("onboarding_responses").insert({ organization_id: org, client_id: lena, goals: "Fett verlieren, straffer werden, stärker werden", experience: "intermediate",
    training_days: 4, available_times: "Mo–Fr ab 17 Uhr, Sa vormittags", facilities: ["gym", "home"], equipment: "Studio mit Langhantel, zu Hause Kurzhanteln bis 12 kg",
    nutrition_preferences: "Vegetarisch an 2–3 Tagen, mag Haferflocken und Quark", restrictions: null, submitted_at: at(-85) }), "Onboarding");
  must(await admin.from("client_nutrition_settings").insert({ client_id: lena, organization_id: org, preferences: "Gerne einfache Gerichte, Meal-Prep sonntags" }), "Ernährungseinstellungen");
  must(await admin.from("client_notes").insert([
    { organization_id: org, client_id: lena, author_id: coach.id, visibility: "internal", body: "Sehr motiviert, braucht klare Struktur. Knie links gelegentlich gereizt – Ausfallschritte vorsichtig steigern.", pinned: true, created_at: at(-84) },
    { organization_id: org, client_id: lena, author_id: coach.id, visibility: "internal", body: "Monatsgespräch: Ziel Kniebeuge 80 kg bis Ende des Quartals vereinbart.", created_at: at(-28) },
    { organization_id: org, client_id: lena, author_id: coach.id, visibility: "shared", body: "Denk an 2 Liter Wasser vor 14 Uhr – das hilft dir beim Hungergefühl am Abend.", created_at: at(-10) },
  ]), "Notizen");

  // ---------- Training ----------
  const slugs = ["back-squat", "bench-press", "deadlift", "romanian-deadlift", "pull-up", "lat-pulldown", "seated-cable-row", "overhead-press", "walking-lunge", "hip-thrust", "plank", "dumbbell-bench-press"];
  const exRows = must(await admin.from("exercises").select("id, slug, name_de").is("organization_id", null).in("slug", slugs), "Übungen");
  const ex = Object.fromEntries(exRows.map((e) => [e.slug, e.id])); const exName = Object.fromEntries(exRows.map((e) => [e.slug, e.name_de]));
  const program = randomUUID(), version = randomUUID(), week = randomUUID();
  must(await admin.from("workout_programs").insert({ id: program, organization_id: org, name: "Oberkörper/Unterkörper 4×", description: "Kraftaufbau mit doppelter Progression, 4 Einheiten pro Woche.", goal: "Kraft & Körperkomposition", created_by: coach.id }), "Programm");
  must(await admin.from("workout_program_versions").insert({ id: version, program_id: program, organization_id: org, version: 1, status: "draft", created_by: coach.id }), "Version");
  must(await admin.from("workout_weeks").insert({ id: week, version_id: version, organization_id: org, week_index: 0, label: "Standardwoche" }), "Woche");
  const days = [
    { idx: 0, name: "Unterkörper A", list: [["back-squat", 4, 6, 8, 60], ["romanian-deadlift", 3, 8, 10, 50], ["walking-lunge", 3, 10, 12, 10], ["plank", 3, 1, 1, null]] },
    { idx: 1, name: "Oberkörper A", list: [["bench-press", 4, 6, 8, 40], ["seated-cable-row", 3, 10, 12, 35], ["overhead-press", 3, 8, 10, 25], ["lat-pulldown", 3, 10, 12, 35]] },
    { idx: 3, name: "Unterkörper B", list: [["deadlift", 3, 5, 6, 70], ["hip-thrust", 3, 8, 12, 60], ["walking-lunge", 3, 10, 12, 10]] },
    { idx: 4, name: "Oberkörper B", list: [["dumbbell-bench-press", 3, 8, 12, 14], ["pull-up", 3, 4, 8, null], ["seated-cable-row", 3, 10, 12, 35], ["overhead-press", 3, 8, 10, 22.5]] },
  ];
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
  must(await admin.from("workout_program_versions").update({ status: "published", published_at: at(-84), effective_from: day(-84) }).eq("id", version), "Veröffentlichen");
  const assignment = randomUUID();
  must(await admin.from("program_assignments").insert({ id: assignment, organization_id: org, program_id: program, client_id: lena, start_date: day(-84), repeat: true, assigned_by: coach.id }), "Planzuweisung");
  // zweiter Plan als Vorlage (nicht zugewiesen)
  must(await admin.from("workout_programs").insert({ organization_id: org, name: "Ganzkörper Einsteiger 3×", description: "Vorlage für neue Kundinnen und Kunden.", goal: "Grundlagen", created_by: coach.id }), "Programm 2");

  for (let w = 12; w >= 0; w--) {
    for (const [k, d] of days.entries()) {
      const offset = -7 * w + d.idx - 6; // letzte Einheit vor ca. 2 Tagen
      if (offset > -1) continue;
      if ((w === 5 && k === 3) || (w === 9 && k === 2)) continue; // realistische Lücken
      const sessionId = randomUUID(); const startedAt = at(offset, 16, 30);
      const prog = 12 - w;
      must(await admin.from("workout_sessions").insert({ id: sessionId, organization_id: org, client_id: lena, assignment_id: assignment, workout_day_id: planned.find((p) => p.dayName === d.name).dayId,
        title: d.name, status: "completed", started_at: startedAt, finished_at: plus(startedAt, 58 + (k * 3)), perceived_exertion: 7 + (w % 3 === 0 ? 1 : 0),
        notes: w === 1 && k === 0 ? "Kniebeuge heute richtig gut, Knie ohne Beschwerden." : null }), "Einheit");
      const sets = [];
      for (const [order, p] of planned.filter((x) => x.dayName === d.name).entries()) {
        const base = p.kg === null ? null : Math.round((p.kg * 0.8 + prog * (p.kg >= 40 ? 2 : 0.5)) * 2) / 2;
        for (let s = 0; s < p.sets; s++) {
          const reps = p.slug === "plank" ? null : Math.max(p.reps - 2 + Math.floor(prog / 4) - (s === p.sets - 1 ? 1 : 0), 3);
          sets.push({ id: randomUUID(), session_id: sessionId, organization_id: org, client_id: lena, exercise_id: ex[p.slug], exercise_name: exName[p.slug], planned_exercise_id: p.weId,
            exercise_order: order, set_index: s, weight_kg: base, reps: p.slug === "pull-up" ? Math.min(3 + Math.floor(prog / 3), 8) : reps,
            duration_seconds: p.slug === "plank" ? 40 + prog * 3 : null, rpe: 7 + (s === p.sets - 1 ? 1 : 0), completed: true, completed_at: plus(startedAt, 5 + order * 12 + s * 3) });
        }
      }
      const r = await admin.from("workout_sets").insert(sets);
      if (r.error && /duration_seconds/.test(r.error.message)) must(await admin.from("workout_sets").insert(sets.map(({ duration_seconds, ...x }) => ({ ...x, reps: x.reps ?? 1 }))), "Sätze");
      else must(r, "Sätze");
    }
  }
  must(await admin.from("activities").insert([
    ...[-20, -13, -9, -6, -2].map((o, i) => ({ id: randomUUID(), organization_id: org, client_id: lena, activity_type: i % 2 ? "walking" : "running", status: "completed", performed_on: day(o),
      duration_min: i % 2 ? 50 : 32 + i, distance_km: i % 2 ? 4.5 : 5 + i * 0.2, avg_heart_rate: i % 2 ? 108 : 152, rpe: i % 2 ? 3 : 6, created_by: cu.id })),
    { id: randomUUID(), organization_id: org, client_id: lena, activity_type: "running", status: "planned", planned_date: day(1), target_duration_min: 35, target_distance_km: 6, coach_note: "Lockeres Tempo, du solltest dich noch unterhalten können.", planned_by: coach.id, created_by: coach.id },
    { id: randomUUID(), organization_id: org, client_id: lena, activity_type: "cycling", status: "planned", planned_date: day(5), target_duration_min: 45, planned_by: coach.id, created_by: coach.id },
  ]), "Aktivitäten");
  must(await admin.from("training_adjustments").insert({ organization_id: org, client_id: lena, program_id: program, exercise_id: ex["back-squat"], exercise_name: exName["back-squat"],
    kind: "increase_weight", decision: "applied", method: "double", reason: "Obergrenze der Wiederholungen in allen Sätzen erreicht", before: { weight_kg: 70 }, after: { weight_kg: 72.5 }, decided_by: coach.id, created_at: at(-3) }), "Anpassung");

  // ---------- Ernährung ----------
  const foodsDef = [
    ["Haferflocken", 372, 13.5, 58.7, 7, 10], ["Magerquark", 67, 12, 4, 0.2, 0], ["Banane", 93, 1.1, 20, 0.3, 1.7], ["Hähnchenbrust", 110, 23, 0, 1.5, 0],
    ["Basmatireis (gekocht)", 130, 2.7, 28, 0.3, 0.4], ["Brokkoli", 35, 3.8, 2.7, 0.4, 3], ["Lachsfilet", 200, 20, 0, 13, 0], ["Kartoffeln (gekocht)", 77, 2, 16, 0.1, 1.8],
    ["Vollkornbrot", 220, 8, 38, 2, 7], ["Eier", 155, 13, 1.1, 11, 0], ["Skyr natur", 63, 11, 4, 0.2, 0], ["Heidelbeeren", 57, 0.7, 14, 0.3, 2.4],
    ["Mandeln", 589, 21, 7, 52, 12], ["Olivenöl", 884, 0, 0, 100, 0], ["Tofu natur", 144, 15, 2, 8.7, 1], ["Vollkornnudeln (gekocht)", 150, 6, 27, 1.5, 4],
  ];
  const foods = {};
  for (const [name, kcal, p, c, f, fib] of foodsDef) { const id = randomUUID(); foods[name] = { id, kcal, p, c, f, fib }; }
  must(await admin.from("foods").insert(Object.entries(foods).map(([name, x]) => ({ id: x.id, organization_id: org, name, unit: "g", kcal: x.kcal, protein_g: x.p, carbs_g: x.c, fat_g: Math.min(x.f, 100), fiber_g: x.fib, source: "custom", created_by: coach.id }))), "Lebensmittel");
  const recipe = randomUUID();
  must(await admin.from("recipes").insert({ id: recipe, organization_id: org, name: "Overnight Oats mit Skyr", description: "Schnelles High-Protein-Frühstück zum Vorbereiten.", instructions: "Alles verrühren, über Nacht kühl stellen, morgens mit Beeren toppen.", servings: 1, prep_minutes: 5, tags: ["Frühstück", "Meal-Prep"], created_by: coach.id }), "Rezept");
  must(await admin.from("recipe_ingredients").insert([["Haferflocken", 60], ["Skyr natur", 200], ["Heidelbeeren", 80], ["Mandeln", 10]].map(([n, a], i) => ({ recipe_id: recipe, organization_id: org, food_id: foods[n].id, amount: a, sort_order: i }))), "Zutaten");
  const nPlan = randomUUID(), nVersion = randomUUID();
  must(await admin.from("nutrition_plans").insert({ id: nPlan, organization_id: org, name: "Defizit moderat – Lena", description: "Leichtes Kaloriendefizit, hoher Proteinanteil.", client_id: lena, created_by: coach.id }), "Ernährungsplan");
  must(await admin.from("nutrition_plan_versions").insert({ id: nVersion, plan_id: nPlan, organization_id: org, version: 1, created_by: coach.id }), "Ernährungsversion");
  const mealsPlan = {
    training: [["breakfast", "Frühstück", [["Haferflocken", 60], ["Magerquark", 250], ["Banane", 120]]], ["lunch", "Mittagessen", [["Hähnchenbrust", 150], ["Basmatireis (gekocht)", 200], ["Brokkoli", 200]]],
      ["snack", "Snack", [["Skyr natur", 200], ["Heidelbeeren", 100]]], ["dinner", "Abendessen", [["Lachsfilet", 130], ["Kartoffeln (gekocht)", 250], ["Brokkoli", 150], ["Olivenöl", 8]]]],
    rest: [["breakfast", "Frühstück", [["Vollkornbrot", 80], ["Eier", 120], ["Heidelbeeren", 80]]], ["lunch", "Mittagessen", [["Tofu natur", 180], ["Vollkornnudeln (gekocht)", 180], ["Brokkoli", 200]]],
      ["snack", "Snack", [["Skyr natur", 200], ["Mandeln", 20]]], ["dinner", "Abendessen", [["Hähnchenbrust", 150], ["Kartoffeln (gekocht)", 200], ["Olivenöl", 8]]]],
  };
  for (const [i, [kind, name, kcal, carbs]] of [["training", "Trainingstag", 2000, 210], ["rest", "Ruhetag", 1750, 150]].entries()) {
    const dayId = randomUUID();
    must(await admin.from("nutrition_days").insert({ id: dayId, version_id: nVersion, organization_id: org, sort_order: i, name, kind, weekdays: kind === "training" ? [1, 2, 4, 5] : [3, 6, 0],
      kcal_target: kcal, protein_target_g: 140, carbs_target_g: carbs, fat_target_g: 60, fiber_target_g: 30, water_target_ml: 2500 }).then((r) => r.error && /weekdays/.test(r.error.message)
      ? admin.from("nutrition_days").insert({ id: dayId, version_id: nVersion, organization_id: org, sort_order: i, name, kind, kcal_target: kcal, protein_target_g: 140, carbs_target_g: carbs, fat_target_g: 60, fiber_target_g: 30, water_target_ml: 2500 }) : r), "Ernährungstag");
    for (const [j, [slot, mname, items]] of mealsPlan[kind].entries()) {
      const mealId = randomUUID();
      must(await admin.from("meals").insert({ id: mealId, day_id: dayId, organization_id: org, sort_order: j, slot, name: mname }), "Mahlzeit");
      must(await admin.from("meal_items").insert(items.map(([n, a], k) => ({ meal_id: mealId, organization_id: org, sort_order: k, food_id: foods[n].id, amount: a }))), "Mahlzeit-Positionen");
    }
  }
  must(await admin.from("nutrition_plan_versions").update({ status: "published", published_at: at(-56), effective_from: day(-56) }).eq("id", nVersion), "Ernährungsplan veröffentlichen");
  const tPlan = randomUUID(), tVersion = randomUUID();
  must(await admin.from("nutrition_plans").insert({ id: tPlan, organization_id: org, name: "Vorlage: Muskelaufbau 2.600 kcal", description: "Ausgangspunkt für Kundinnen und Kunden im Aufbau.", is_template: true, created_by: coach.id }), "Ernährungsvorlage");
  must(await admin.from("nutrition_plan_versions").insert({ id: tVersion, plan_id: tPlan, organization_id: org, version: 1, created_by: coach.id }), "Vorlagenversion");
  must(await admin.from("nutrition_days").insert({ version_id: tVersion, organization_id: org, sort_order: 0, name: "Standardtag", kind: "custom", kcal_target: 2600, protein_target_g: 160, carbs_target_g: 320, fat_target_g: 75, water_target_ml: 3000 }), "Vorlagentag");
  must(await admin.from("nutrition_plan_versions").update({ status: "published", published_at: at(-70), effective_from: day(-70) }).eq("id", tVersion), "Vorlage veröffentlichen");
  for (const [name, kcal, prot] of [["Fettabbau 1.800 kcal", 1800, 140], ["Erhalt 2.200 kcal", 2200, 130]]) {
    const gp = randomUUID(), gv = randomUUID();
    must(await admin.from("nutrition_plans").insert({ id: gp, organization_id: org, name, description: "Allgemeiner Plan mit Tageszielen.", created_by: coach.id }), "Ernährungsplan allgemein");
    must(await admin.from("nutrition_plan_versions").insert({ id: gv, plan_id: gp, organization_id: org, version: 1, created_by: coach.id }), "Version allgemein");
    must(await admin.from("nutrition_days").insert({ version_id: gv, organization_id: org, sort_order: 0, name: "Standardtag", kind: "custom", kcal_target: kcal, protein_target_g: prot, carbs_target_g: Math.round((kcal - prot * 4 - 65 * 9) / 4), fat_target_g: 65, water_target_ml: 2500 }), "Tag allgemein");
    must(await admin.from("nutrition_plan_versions").update({ status: "published", published_at: at(-60), effective_from: day(-60) }).eq("id", gv), "Allgemein veröffentlichen");
  }
  must(await admin.from("nutrition_assignments").insert({ organization_id: org, plan_id: nPlan, client_id: lena, start_date: day(-56), assigned_by: coach.id }), "Ernährungszuweisung");
  const logs = []; const water = [];
  for (let o = -10; o <= 0; o++) {
    const kind = [1, 2, 4, 5].includes(new Date(day(o)).getUTCDay()) ? "training" : "rest";
    for (const [slot, , items] of mealsPlan[kind]) {
      if (o === 0 && slot !== "breakfast") continue;
      if (o === -4 && slot === "snack") continue;
      for (const [n, a] of items) {
        const f = foods[n]; const amt = Math.round(a * (o % 3 === 0 ? 1.1 : 1));
        logs.push({ id: randomUUID(), organization_id: org, client_id: lena, log_date: day(o), slot, food_id: f.id, name: n, amount: amt, unit: "g",
          kcal: Math.round(f.kcal * amt / 100), protein_g: +(f.p * amt / 100).toFixed(1), carbs_g: +(f.c * amt / 100).toFixed(1), fat_g: +(f.f * amt / 100).toFixed(1), fiber_g: +(f.fib * amt / 100).toFixed(1) });
      }
    }
    water.push({ client_id: lena, organization_id: org, log_date: day(o), ml: o === 0 ? 750 : 1800 + ((o * 37) % 5) * 200 });
  }
  must(await cu.client.from("nutrition_logs").insert(logs).then((r) => r.error ? admin.from("nutrition_logs").insert(logs) : r), "Ernährungstagebuch");
  must(await admin.from("water_logs").insert(water), "Wasser");
  must(await admin.from("nutrition_feedback").insert({ organization_id: org, client_id: lena, log_date: day(-3), author_id: coach.id, body: "Super Protein-Bilanz! Abends gern etwas mehr Gemüse dazu." }), "Ernährungsfeedback");

  // ---------- Fortschritt ----------
  const meas = [];
  for (let w = 12; w >= 0; w--) {
    meas.push({ id: randomUUID(), organization_id: org, client_id: lena, metric_key: "weight", measured_on: day(-7 * w - 1), value: +(71.8 - (12 - w) * 0.38 + (w % 3 === 0 ? 0.2 : 0)).toFixed(1), created_by: cu.id });
    if (w % 2 === 0) {
      meas.push({ id: randomUUID(), organization_id: org, client_id: lena, metric_key: "waist", measured_on: day(-7 * w - 1), value: +(82 - (12 - w) * 0.4).toFixed(1), created_by: cu.id });
      meas.push({ id: randomUUID(), organization_id: org, client_id: lena, metric_key: "hip", measured_on: day(-7 * w - 1), value: +(101 - (12 - w) * 0.25).toFixed(1), created_by: cu.id });
    }
    if (w % 4 === 0) meas.push({ id: randomUUID(), organization_id: org, client_id: lena, metric_key: "body_fat", measured_on: day(-7 * w - 1), value: +(29 - (12 - w) * 0.25).toFixed(1), source_note: "Körperfettwaage (Schätzwert)", created_by: coach.id });
  }
  must(await admin.from("body_measurements").insert(meas), "Messwerte");
  must(await admin.from("goals").insert([
    { organization_id: org, client_id: lena, metric_key: "weight", start_value: 71.8, target_value: 66.5, start_date: day(-85), target_date: day(60), note: "Ziel mit sanftem Defizit", status: "active", created_by: coach.id },
    { organization_id: org, client_id: lena, metric_key: "waist", start_value: 82, target_value: 76, start_date: day(-85), target_date: day(60), status: "active", created_by: coach.id },
  ]), "Ziele");
  const assTests = [
    { key: "pushups", label: "Liegestütze (max.)", category: "strength", unit: "reps", higher_is_better: true },
    { key: "plank", label: "Unterarmstütz", category: "strength", unit: "s", higher_is_better: true },
    { key: "cooper", label: "Cooper-Test (12 Min.)", category: "endurance", unit: "m", higher_is_better: true },
    { key: "sit_reach", label: "Sit-and-Reach", category: "flexibility", unit: "cm", higher_is_better: true },
  ];
  const tpl = randomUUID();
  must(await admin.from("assessment_templates").insert({ id: tpl, organization_id: org, name: "Fitness-Basistest", description: "Alle 6 Wochen wiederholen.", tests: assTests, created_by: coach.id }), "Testvorlage");
  for (const [o, vals] of [[-84, [6, 45, 1950, 2]], [-42, [10, 70, 2150, 5]], [-2, [14, 95, 2300, 7]]]) {
    const aid = randomUUID();
    must(await admin.from("assessments").insert({ id: aid, organization_id: org, client_id: lena, template_id: tpl, title: "Fitness-Basistest", tests: assTests, performed_on: day(o), visible_to_client: true,
      coach_comment: o === -2 ? "Deutliche Verbesserung in allen Bereichen – besonders Rumpfkraft!" : null, created_by: coach.id }), "Test");
    must(await admin.from("assessment_results").insert(assTests.map((t, i) => ({ assessment_id: aid, test_key: t.key, organization_id: org, client_id: lena, value: vals[i] }))), "Testergebnisse");
  }

  // ---------- Check-ins ----------
  const questions = [
    { key: "training_adherence", kind: "scale", label: "Wie gut hast du den Trainingsplan umgesetzt?", required: true, config: { min: 1, max: 10, step: 1 }, metric_key: "training_adherence" },
    { key: "nutrition_adherence", kind: "scale", label: "Wie gut hast du den Ernährungsplan umgesetzt?", required: true, config: { min: 1, max: 10, step: 1 }, metric_key: "nutrition_adherence" },
    { key: "sleep_quality", kind: "scale", label: "Schlafqualität", required: false, config: { min: 1, max: 10, step: 1 }, metric_key: "sleep_quality" },
    { key: "energy", kind: "scale", label: "Energielevel", required: false, config: { min: 1, max: 10, step: 1 }, metric_key: "energy" },
    { key: "stress", kind: "scale", label: "Stresslevel", required: false, config: { min: 1, max: 10, step: 1 }, metric_key: "stress" },
    { key: "week_review", kind: "long_text", label: "Wie lief deine Woche?", required: false, config: {}, metric_key: null },
  ];
  const template = must(await coach.client.rpc("save_checkin_template", { p_org: org, p_template: null, p_name: "Wöchentlicher Check-in", p_description: "Jeden Sonntag", p_questions: questions }), "Check-in-Vorlage");
  const reviews = ["Erste Woche geschafft! Muskelkater, aber motiviert.", "Ernährung klappt gut, Mealprep am Sonntag hilft.", "Stressige Arbeitswoche, ein Training ausgefallen.",
    "Wieder voll dabei. Kniebeuge fühlt sich stabiler an.", "Wochenende mit Familienfeier – trotzdem im Rahmen geblieben.", "Neue Bestleistung beim Kreuzheben!", "Schlaf etwas schlechter, sonst alles gut.",
    "Hose sitzt lockerer, sehr happy!", "Training super, Ernährung 90 %.", "Gute Woche, mehr Schritte als sonst."];
  const feedbacks = ["Starker Start – Muskelkater ist normal und wird weniger.", "Mealprep ist dein Gamechanger, weiter so!", "Kein Problem, Konstanz über Wochen zählt.",
    "Top! Nächste Woche +2,5 kg bei den Kniebeugen.", "Genau richtig umgesetzt – genießen ist erlaubt.", "Glückwunsch zur Bestleistung!", "Versuch abends 30 Min. ohne Bildschirm.",
    "Das ist der beste Fortschritt – Maßband lügt nicht.", "Sehr konstant, ich passe die Kalorien minimal an."];
  for (let w = 10; w >= 0; w--) {
    const id = must(await coach.client.rpc("request_checkin", { p_client: lena, p_template: template, p_due: day(-7 * w) }), "Check-in anfordern");
    if (w === 0) continue; // offener Check-in für die Kundin
    const answers = { training_adherence: Math.min(10, 7 + ((w + 1) % 3)), nutrition_adherence: Math.min(10, 6 + ((w + 2) % 4)), sleep_quality: 6 + (w % 3), energy: 6 + ((10 - w) % 4), stress: 3 + (w % 4), week_review: reviews[10 - w] };
    must(await cu.client.rpc("submit_checkin", { p_checkin: id, p_answers: answers, p_note: "", p_call_requested: false, p_final: true }), "Check-in einreichen");
    if (w >= 2) {
      must(await coach.client.from("checkin_feedback").insert({ organization_id: org, checkin_id: id, client_id: lena, author_id: coach.id, body: feedbacks[10 - w] }), "Feedback");
      must(await coach.client.from("checkins").update({ status: "completed" }).eq("id", id), "Check-in abschließen");
    }
  }
  must(await admin.from("checkin_schedules").insert({ organization_id: org, client_id: lena, template_id: template, interval_days: 7, start_date: day(7), active: true, created_by: coach.id }), "Check-in-Rhythmus");

  // ---------- Gewohnheiten ----------
  const habits = [
    { id: randomUUID(), title: "10.000 Schritte", kind: "count", target_value: 10000, unit: "Schritte" },
    { id: randomUUID(), title: "2,5 Liter Wasser", kind: "check" },
    { id: randomUUID(), title: "7+ Stunden Schlaf", kind: "check" },
  ];
  must(await admin.from("habits").insert(habits.map((h) => ({ ...h, target_value: h.target_value ?? null, unit: h.unit ?? null, organization_id: org, client_id: lena, start_date: day(-42), created_by: coach.id }))), "Gewohnheiten");
  const hl = [];
  for (let i = 42; i >= 1; i--) {
    if (i % 5 !== 0) hl.push({ habit_id: habits[0].id, log_date: day(-i), organization_id: org, client_id: lena, value: 7500 + ((i * 1373) % 6000) });
    if (i % 4 !== 1) hl.push({ habit_id: habits[1].id, log_date: day(-i), organization_id: org, client_id: lena, value: 1 });
    if (i % 3 !== 0) hl.push({ habit_id: habits[2].id, log_date: day(-i), organization_id: org, client_id: lena, value: 1 });
  }
  must(await admin.from("habit_logs").insert(hl), "Gewohnheitseinträge");
  must(await admin.from("habit_comments").insert({ organization_id: org, habit_id: habits[0].id, client_id: lena, author_id: coach.id, body: "Starke Serie – 6 Wochen fast jeden Tag über 7.500!" }), "Gewohnheitskommentar");

  // ---------- Kalender, Aufgaben ----------
  must(await admin.from("appointment_types").insert([
    { organization_id: org, name: "Monatsgespräch (Video)", description: "Rückblick, Ziele, Planung", kind: "coaching_call", duration_min: 30, location: "video", client_bookable: true },
    { organization_id: org, name: "Erstgespräch", description: "Kostenloses Kennenlernen", kind: "consultation", duration_min: 20, location: "video", client_bookable: false },
    { organization_id: org, name: "Personal Training", kind: "training", duration_min: 60, location: "in_person", location_detail: "Studio Köln (fiktiv)", client_bookable: true },
  ]), "Terminarten");
  must(await admin.from("availability_rules").insert([1, 2, 3, 4, 5].map((wd) => ({ organization_id: org, user_id: coach.id, weekday: wd, start_time: "09:00", end_time: "18:00" }))), "Verfügbarkeit");
  must(await admin.from("appointments").insert([
    { organization_id: org, kind: "coaching_call", title: "Monatsgespräch", host_user_id: coach.id, client_id: lena, starts_at: at(-28, 16), ends_at: plus(at(-28, 16), 30), location: "video", status: "completed" },
    { organization_id: org, kind: "training", title: "Technik-Session Kniebeuge", host_user_id: coach.id, client_id: lena, starts_at: at(-12, 7), ends_at: plus(at(-12, 7), 60), location: "in_person", location_detail: "Studio Köln (fiktiv)", status: "completed" },
    { organization_id: org, kind: "coaching_call", title: "Monatsgespräch", host_user_id: coach.id, client_id: lena, starts_at: at(2, 16), ends_at: plus(at(2, 16), 30), location: "video", meeting_url: "https://meet.example.com/demo" },
    { organization_id: org, kind: "training", title: "Personal Training", host_user_id: coach.id, client_id: lena, starts_at: at(6, 7), ends_at: plus(at(6, 7), 60), location: "in_person", location_detail: "Studio Köln (fiktiv)" },
    { organization_id: org, kind: "consultation", title: "Erstgespräch Jana Probe (Interessentin)", host_user_id: coach.id, starts_at: at(1, 10), ends_at: plus(at(1, 10), 20), location: "video" },
    { organization_id: org, kind: "custom", title: "Content planen", host_user_id: coach.id, starts_at: at(3, 8), ends_at: plus(at(3, 8), 90), location: "in_person" },
  ]), "Termine");
  const task = (title, due, extra = {}) => ({ organization_id: org, created_by: coach.id, assignee_user_id: coach.id, audience: "team", priority: "normal", title, client_id: lena, due_at: due, description: null, ...extra });
  must(await admin.from("tasks").insert([
    task("Check-in von Lena prüfen", at(0, 18), { priority: "high" }),
    task("Trainingsplan Block 2 vorbereiten", at(4)),
    task("Rechnung Dezember prüfen", at(1)),
    task("Fortschrittsfotos hochladen", at(3), { audience: "client", assignee_user_id: null, description: "Vorne, seitlich, hinten – gleiches Licht wie letztes Mal." }),
    task("Einkaufsliste für Meal-Prep erstellen", at(-1), { audience: "client", assignee_user_id: null, status: "done", completed_at: at(-1, 12) }),
  ].map((t) => ({ status: "open", completed_at: null, ...t }))), "Aufgaben");

  // ---------- Nachrichten ----------
  must(await admin.from("message_snippets").insert([
    { organization_id: org, owner_id: coach.id, title: "Check-in-Erinnerung", body: "Hi! Denk bitte an deinen Check-in bis Sonntagabend 🙂" },
    { organization_id: org, owner_id: coach.id, title: "Neuer Plan", body: "Dein neuer Plan ist online – schau ihn dir in Ruhe an und melde dich bei Fragen." },
  ]), "Textbausteine");
  const conv = must(await coach.client.rpc("ensure_direct_conversation", { p_client: lena }), "Unterhaltung");
  const chat = [
    [coach, "Hi Lena, willkommen im Coaching! Dein Trainingsplan ist freigeschaltet. 💪", -84], [cu, "Danke Alex! Freue mich riesig, morgen geht's los.", -84],
    [cu, "Kurze Frage: Kann ich die Ausfallschritte durch Bulgarian Split Squats ersetzen?", -40], [coach, "Klar, gleiche Satz- und Wiederholungszahlen. Starte etwas leichter.", -40],
    [coach, "Dein Feedback zum Check-in ist online – starke Woche!", -14], [cu, "Neue Bestleistung beim Kreuzheben: 85 kg × 5 🎉", -6],
    [coach, "Mega! Genau so geht Progression. Nächste Woche probieren wir 87,5.", -6], [cu, "Bin am Wochenende auf einer Hochzeit – worauf soll ich achten?", -2],
    [coach, "Genieß den Abend! Tagsüber proteinreich und leicht essen, viel Wasser – und am nächsten Tag ganz normal weiter.", -2],
  ];
  for (const [who, body, o] of chat) {
    const r = await who.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: who.id, body });
    must(r, "Nachricht");
  }
  // Zeitpunkte nachträglich verteilen (Darstellung)
  const msgs = must(await admin.from("messages").select("id").eq("conversation_id", conv).order("created_at"), "Nachrichten lesen");
  for (const [i, m] of msgs.entries()) await admin.from("messages").update({ created_at: at(chat[i][2], 8 + i % 10, (i * 7) % 60) }).eq("id", m.id);
  await admin.from("conversations").update({ last_message_at: at(-2, 16, 3) }).eq("id", conv);

  // ---------- Vertrag, Zahlungen, Rechnungen ----------
  must(await admin.from("payment_settings").upsert({ organization_id: org, invoice_prefix: "DEMO-", tax_mode: "small_business", payment_terms_days: 14,
    invoice_footer: "Demo-Rechnung mit fiktiven Daten – keine echte Forderung." }), "Zahlungseinstellungen");
  const contract = randomUUID();
  must(await admin.from("coaching_contracts").insert({ id: contract, organization_id: org, client_id: lena, package_id: pkgId, status: "active", title: "Online-Coaching Premium",
    billing: "monthly", price_cents: 14900, currency: "EUR", start_date: day(-84), min_term_end: day(8), notice_days: 14, auto_renew: true, renewal_months: 1,
    services: ["Trainingsplan", "Ernährungsplan", "Wöchentlicher Check-in", "Chat-Support", "Monatliches Video-Gespräch"],
    body: "Demo-Vertrag (fiktiv). Leistungen: individueller Trainings- und Ernährungsplan, wöchentlicher Check-in, Chat-Support, monatliches Video-Gespräch.",
    sent_at: at(-86), accepted_at: at(-85), accepted_by: cu.id, created_by: coach.id }), "Vertrag");
  const payments = [];
  for (let m = 0; m < 4; m++) {
    const id = randomUUID(); const start = -84 + m * 28;
    payments.push(id);
    must(await admin.from("coaching_payments").insert({ id, organization_id: org, client_id: lena, contract_id: contract, description: `Online-Coaching Premium – Monat ${m + 1}`,
      amount_cents: 14900, currency: "EUR", due_date: day(start + 14), service_period_start: day(start), service_period_end: day(start + 27), status: "open", created_by: coach.id }), "Zahlung");
    must(await coach.client.rpc("issue_invoice", { p_payment: id, p_recipient: { name: "Lena Beispiel", address: "Beispielweg 12", postalCode: "50823", city: "Köln", country: "DE" } }), "Rechnung");
    if (m < 3) must(await coach.client.rpc("record_payment", { p_payment: id, p_method: "bank_transfer", p_paid_at: at(start + 5), p_reference: `Überweisung Monat ${m + 1}` }), "Zahlung erfassen");
  }

  // ---------- Leads ----------
  const leads = [
    ["Jana", "Probe", "call_scheduled", "website", -3], ["Max", "Muster", "new", "instagram", -1], ["Sophie", "Fiktiv", "offer_sent", "empfehlung", -8],
    ["Paul", "Platzhalter", "contacted", "website", -5], ["Nina", "Neu", "won", "instagram", -20], ["Ben", "Beispiel", "rejected", "website", -30],
  ];
  for (const [first, last, status, source, o] of leads) {
    const id = randomUUID();
    must(await admin.from("leads").insert({ id, organization_id: org, status, first_name: first, last_name: last, email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`, source,
      answers: { ziel: "Abnehmen und fitter werden" }, privacy_consent_at: at(o), assigned_user_id: coach.id, follow_up_at: status === "new" || status === "contacted" ? day(2) : null,
      package_id: pkgId, status_changed_at: at(o + 1), created_at: at(o) }), "Lead");
    must(await admin.from("lead_activities").insert({ organization_id: org, lead_id: id, kind: "note", body: status === "rejected" ? "Budget passt aktuell nicht." : "Anfrage über Kontaktformular, Ziel: Fettabbau.", created_by: coach.id }), "Lead-Aktivität");
  }

  // ---------- Roadmap ----------
  must(await admin.from("roadmap_items").insert([
    { kind: "phase", title: "Phase 1: Grundlagen & Technik", start_date: day(-84), end_date: day(-43), status: "done", completed_at: at(-43) },
    { kind: "phase", title: "Phase 2: Kraftaufbau & Defizit", start_date: day(-42), end_date: day(14), status: "planned" },
    { kind: "milestone", title: "Kniebeuge 80 kg × 5", start_date: day(14), status: "planned" },
    { kind: "phase", title: "Phase 3: Diet Break & Erhalt", start_date: day(15), end_date: day(42), status: "planned" },
    { kind: "goal", title: "Zielgewicht 66,5 kg", start_date: day(60), status: "planned" },
  ].map((r) => ({ ...r, end_date: r.end_date ?? null, completed_at: r.completed_at ?? null, organization_id: org, client_id: lena, visible_to_client: true, created_by: coach.id }))), "Roadmap");

  // ---------- Kundenbefragung ----------
  const sq = [
    { key: "rating", kind: "rating", label: "Wie zufrieden bist du mit dem Coaching?", required: true },
    { key: "nps", kind: "nps", label: "Wie wahrscheinlich empfiehlst du uns weiter?", required: false },
    { key: "good", kind: "text", label: "Was gefällt dir besonders?", required: false },
  ];
  const survey = randomUUID();
  must(await admin.from("surveys").insert({ id: survey, organization_id: org, kind: "satisfaction", title: "Zufriedenheit nach 8 Wochen", intro: "Dauert nur 1 Minute.", questions: sq, status: "active", created_by: coach.id }), "Umfrage");
  must(await admin.from("survey_requests").insert({ organization_id: org, survey_id: survey, client_id: lena, questions: sq, title: "Zufriedenheit nach 8 Wochen", sent_by: coach.id, sent_at: at(-25), responded_at: at(-24),
    answers: { rating: 5, nps: 10, good: "Schnelles Feedback und der Plan passt perfekt in meinen Alltag." } }), "Umfrage-Antwort");

  // ---------- Gruppen, Community, Challenge ----------
  const group = randomUUID();
  must(await admin.from("client_groups").insert({ id: group, organization_id: org, name: "Fit in den Winter", color: "#c9a227", description: "Gruppen-Challenge Dezember", client_visible: true }), "Gruppe");
  must(await admin.from("client_group_members").insert({ group_id: group, client_id: lena, organization_id: org }), "Gruppenmitglied");
  await admin.from("community_settings").upsert({ organization_id: org, rules: "Respektvoll bleiben, keine Werbung, keine medizinischen Ratschläge." });
  for (const [uid, name] of [[coach.id, "Alex (Coach)"], [cu.id, "Lena B."]]) await admin.from("community_profiles").upsert({ organization_id: org, user_id: uid, display_name: name, accepted_rules_at: new Date().toISOString() });
  const space = randomUUID();
  must(await admin.from("community_spaces").insert({ id: space, organization_id: org, name: "Allgemein", description: "Austausch, Fragen, Erfolge", posting: "all", created_by: coach.id }), "Community-Bereich");
  const post1 = randomUUID(), post2 = randomUUID();
  must(await coach.client.from("community_posts").insert({ id: post1, space_id: space, organization_id: org, author_name: "x", body: "Willkommen in der Community! 🎉 Stellt euch gern kurz vor: Was ist euer Ziel für die nächsten 8 Wochen?", pinned: true }), "Beitrag 1");
  must(await cu.client.from("community_comments").insert({ post_id: post1, organization_id: org, author_name: "x", body: "Hi! Mein Ziel: Kniebeuge 80 kg und 5 kg weniger. 💪" }), "Kommentar 1");
  must(await cu.client.from("community_posts").insert({ id: post2, space_id: space, organization_id: org, author_name: "x", body: "Mein Meal-Prep-Tipp: Sonntags Reis, Hähnchen und Ofengemüse für 3 Tage vorbereiten – spart so viel Zeit!" }), "Beitrag 2");
  must(await coach.client.from("community_comments").insert({ post_id: post2, organization_id: org, author_name: "x", body: "Top-Tipp! Genau so wird's alltagstauglich." }), "Kommentar 2");
  const ch = randomUUID();
  must(await admin.from("challenges").insert({ id: ch, organization_id: org, title: "Dezember-Workout-Challenge", description: "12 Trainingseinheiten im Dezember – wer ist dabei?", metric: "workouts", target: 12, starts_on: day(-10), ends_on: day(20), group_id: group, leaderboard: "anonymous", status: "active", created_by: coach.id }), "Challenge");
  must(await admin.from("challenge_participants").insert({ challenge_id: ch, client_id: lena, organization_id: org, alias: "Läuferin 1", show_name: false }), "Teilnahme");

  // ---------- Kurs, Bibliothek ----------
  const course = randomUUID();
  must(await admin.from("courses").insert({ id: course, organization_id: org, kind: "course", title: "Ernährung leicht gemacht", summary: "In 6 Lektionen zu einer alltagstauglichen Ernährung.",
    description: "Grundlagen zu Kalorien, Makros, Einkauf und Meal-Prep – kompakt und praxisnah.", status: "draft", access: "free", created_by: coach.id }), "Kurs");
  const mods = [["Grundlagen", [["Kalorien verstehen", "Energiebilanz einfach erklärt: Warum ein moderates Defizit nachhaltiger ist als Crash-Diäten."], ["Makronährstoffe", "Protein, Kohlenhydrate, Fett – welche Rolle sie spielen und wie du sie verteilst."], ["Protein im Alltag", "So kommst du ohne Shakes auf 1,6–2 g Protein pro kg Körpergewicht."]]],
    ["Praxis", [["Clever einkaufen", "Einkaufsliste, Basics für die Vorratskammer und Etiketten lesen."], ["Meal-Prep in 60 Minuten", "Schritt für Schritt: 3 Tage vorbereiten mit einer Einkaufsrunde."], ["Essen gehen & Feiern", "Strategien für Restaurant, Feiern und Urlaub ohne schlechtes Gewissen."]]]];
  const lessonIds = [];
  for (const [mi, [title, lessons]] of mods.entries()) {
    const mid = randomUUID();
    must(await admin.from("course_modules").insert({ id: mid, course_id: course, organization_id: org, position: mi, title }), "Kursmodul");
    for (const [li, [lt, body]] of lessons.entries()) { const lid = randomUUID(); lessonIds.push(lid); must(await admin.from("course_lessons").insert({ id: lid, course_id: course, module_id: mid, organization_id: org, position: li, title: lt, body }), "Lektion"); }
  }
  must(await admin.from("courses").update({ status: "published", published_at: at(-60) }).eq("id", course), "Kurs veröffentlichen");
  const enr = randomUUID();
  must(await admin.from("course_enrollments").insert({ id: enr, course_id: course, organization_id: org, client_id: lena, source: "manual", status: "active", started_at: at(-50), granted_by: coach.id }), "Kurs-Einschreibung");
  must(await admin.from("course_progress").insert(lessonIds.slice(0, 4).map((l, i) => ({ enrollment_id: enr, lesson_id: l, organization_id: org, client_id: lena, completed_at: at(-48 + i * 5) }))), "Kursfortschritt");
  must(await admin.from("library_items").insert([
    { organization_id: org, kind: "article", title: "Richtig aufwärmen in 8 Minuten", description: "Kurzes Aufwärmprogramm vor jedem Krafttraining.", category: "Training", tags: ["Aufwärmen"],
      body: "1. 3 Minuten lockeres Cardio\n2. Hüftkreisen, Schulterkreisen\n3. 2 leichte Aufwärmsätze der ersten Übung mit 50 % und 70 %.", status: "published", audience: "all_clients", published_at: at(-70), created_by: coach.id },
    { organization_id: org, kind: "article", title: "Proteinreiche Snacks unter 200 kcal", description: "Ideen für unterwegs.", category: "Ernährung", tags: ["Snacks", "Protein"],
      body: "• Skyr mit Beeren\n• 2 gekochte Eier\n• Hüttenkäse mit Gurke\n• Edamame\n• Proteinpudding", status: "published", audience: "all_clients", published_at: at(-50), created_by: coach.id },
    { organization_id: org, kind: "article", title: "Schlaf als Leistungsfaktor", description: "Warum 7–9 Stunden Schlaf deinen Fortschritt beschleunigen.", category: "Regeneration", tags: ["Schlaf"],
      body: "Feste Schlafenszeiten, dunkles kühles Zimmer, 60 Minuten vor dem Schlafen keine Bildschirme.", status: "published", audience: "all_clients", published_at: at(-20), created_by: coach.id },
  ]), "Bibliothek");

  // ---------- Studio ----------
  const loc = randomUUID();
  must(await admin.from("locations").insert({ id: loc, organization_id: org, name: "Studio Köln (fiktiv)", address: "Musterstraße 1, 50667 Köln", is_active: true }), "Standort");
  const classes = [];
  for (const [o, h, title] of [[-7, 18, "Functional Training"], [-3, 18, "Mobility & Core"], [1, 18, "Functional Training"], [4, 9, "Langhantel-Technik"], [8, 18, "Mobility & Core"]]) {
    const id = randomUUID(); classes.push({ id, o });
    must(await admin.from("studio_classes").insert({ id, organization_id: org, location_id: loc, title, description: "Kleingruppe, max. 8 Personen", trainer_user_id: coach.id, starts_at: at(o, h), ends_at: plus(at(o, h), 60), capacity: 8, waitlist: true, cancel_hours: 12, created_by: coach.id }), "Kurs (Studio)");
  }
  for (const c of classes.slice(0, 3)) must(await admin.from("class_bookings").insert({ class_id: c.id, organization_id: org, client_id: lena, status: c.o < 0 ? "attended" : "booked", checked_in_at: c.o < 0 ? at(c.o, 17, 55) : null }), "Buchung");
  must(await admin.from("studio_visits").insert(classes.slice(0, 2).map((c) => ({ organization_id: org, location_id: loc, client_id: lena, class_id: c.id, method: "qr", checked_in_at: at(c.o, 17, 55) }))), "Besuche");

  // ---------- Coach-Website ----------
  must(await admin.from("coach_sites").upsert({ organization_id: org, published: true, published_at: new Date().toISOString(), headline: "Online-Coaching für Kraft & Körperkomposition (Demo)",
    about: "Das ist eine Demo-Seite mit fiktiven Inhalten. Hier stellt sich normalerweise der Coach vor: Ausbildung, Philosophie und wie die Zusammenarbeit abläuft.",
    qualifications: ["Fitnesstrainer-Lizenz (Beispiel)", "Ernährungsberater (Beispiel)"], focus_areas: ["Kraftaufbau", "Fettabbau", "Frauen-Coaching"], languages: ["Deutsch", "Englisch"],
    formats: ["online", "hybrid"], location_text: "Köln & online", package_ids: [pkgId], show_prices: true, show_application: true, show_contact: true, noindex: true,
    qualifications_confirmed_at: new Date().toISOString(), imprint: "Dies ist eine Demo-Seite mit fiktiven Inhalten und kein echtes Angebot. Anbieterkennzeichnung der Plattform: https://coachwerk.vyronshop.de/impressum",
    seo_title: "Demo Coaching A-I-1", seo_description: "Demo-Seite mit fiktiven Inhalten." }), "Coach-Website");

  // ---------- Abschluss ----------
  for (const a of autos) if (a.enabled) await admin.from("automations").update({ enabled: true }).eq("id", a.id);
  await admin.from("automation_runs").delete().eq("organization_id", org).in("status", ["pending"]);
  await admin.from("email_outbox").delete().eq("organization_id", org).neq("status", "sent");
  await admin.from("clients").update({ last_activity_at: at(-1, 19) }).eq("id", lena);
  console.log(JSON.stringify({ org, coach: COACH_EMAIL, client: CLIENT_EMAIL }));
}

if (process.argv.includes("--remove")) await removeDemo(); else await seed();
