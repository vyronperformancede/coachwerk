#!/usr/bin/env node
// Zusatzdaten für die Screenshots des Hilfe-Centers (nur lokal, fiktive Daten).
// Voraussetzung: `pnpm demo:seed` ist gelaufen. Legt an:
//   - Selbst-Trackerin „Jana Beispiel“ (persönlicher Bereich, Premium ohne Stripe) mit Trainings, Messwerten,
//     Gewohnheiten und Cardio,
//   - Super-Admin mit TOTP-2FA (für die Admin-Screenshots),
//   - Business-Tarif und freigegebenen Steckbrief für „Demo Coaching“,
//   - Mahlzeitenfotos (gezeichnete Teller) für Jana und – mit DEMO_PASSWORD – für Lena inkl. Coach-Kommentar.
// Zugangsdaten landen nur in .help-shots.json (git-ignoriert). Nie gegen Produktion ausführen.
import { existsSync, writeFileSync } from "node:fs";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { seedNutrition } from "./nutrition-demo.mjs";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };
if (!URL_ || !ANON || !SERVICE) fail("Supabase-Umgebung fehlt (.env.local).");
if (!["127.0.0.1", "localhost"].includes(new URL(URL_).hostname)) fail("Nur gegen den lokalen Supabase-Stack.");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const must = (res, what) => { if (res.error) fail(`${what}: ${res.error.message}`); return res.data; };
const day = (o) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + o); return d.toISOString().slice(0, 10); };
const at = (o, h = 9) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + o); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
const DOMAIN = "help.coachwerk.invalid";

// RFC 6238 TOTP (SHA-1, 30 s, 6 Stellen)
function base32(s) { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0"); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
export function totp(secret, t = Date.now()) {
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = createHmac("sha1", base32(secret)).update(ctr).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function removeOld() {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (u.email?.endsWith(`@${DOMAIN}`)) {
    await admin.from("organizations").delete().eq("created_by", u.id).eq("kind", "personal");
    await admin.auth.admin.deleteUser(u.id);
  }
}

async function user(label, name, password, extra = {}) {
  const email = `${label}@${DOMAIN}`;
  const created = must(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }), `Konto ${label}`);
  const id = created.user.id;
  if (extra.self) must(await admin.from("profiles").update({ account_type: "self" }).eq("id", id), "Kontoart");
  const client = createClient(URL_, ANON, opts);
  must(await client.auth.signInWithPassword({ email, password }), `Anmeldung ${label}`);
  return { id, email, client };
}

// Kalendertag in der App-Zeitzone (Tagebuch zeigt den Tag in Europe/Berlin)
const localDay = (o) => { const d = new Date(Date.now() + o * 86_400_000); return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d); };

// Gezeichneter Teller (kein echtes Foto) als Mahlzeitenfoto des angemeldeten Kunden
async function mealPhoto(session, orgId, clientId, uploader, date, slot, note, colors) {
  const [a, b, c] = colors;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="100%" height="100%" fill="#2f2622"/>
    <circle cx="600" cy="450" r="390" fill="#efebe3"/><circle cx="600" cy="450" r="315" fill="#fff"/>
    <ellipse cx="500" cy="400" rx="130" ry="90" fill="${a}"/><circle cx="700" cy="370" r="80" fill="${b}"/><circle cx="745" cy="450" r="70" fill="${b}"/>
    <ellipse cx="610" cy="570" rx="150" ry="70" fill="${c}"/></svg>`;
  const jpg = await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
  const id = randomUUID();
  const path = `${orgId}/${clientId}/meal_photo/${id}.jpg`;
  must(await session.from("files").insert({ id, organization_id: orgId, client_id: clientId, uploaded_by: uploader, purpose: "meal_photo", path, mime_type: "image/jpeg", size_bytes: jpg.length, width: 1200, height: 900 }), "Fotodatei");
  must(await session.storage.from("client-files").upload(path, jpg, { contentType: "image/jpeg" }), "Foto hochladen");
  must(await session.from("files").update({ status: "ready" }).eq("id", id), "Foto bereit");
  const photoId = randomUUID();
  must(await session.from("meal_photos").insert({ id: photoId, organization_id: orgId, client_id: clientId, file_id: id, log_date: date, slot, note }), "Mahlzeitenfoto");
  return photoId;
}

await removeOld();
const password = `Help-${randomBytes(9).toString("base64url")}`;

// Schalter für Selbst-Tracker, Empfehlungen und „Coach finden“ (lokal)
must(await admin.from("feature_flags").upsert([
  { key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: true },
  { key: "referral.program", description: "Empfehlungsprogramm", enabled: true },
]), "Feature Flags");
must(await admin.from("system_settings").upsert({ key: "marketplace.min_listings", value: { count: 1 } }), "Mindestzahl Steckbriefe (lokal)");

// Super-Admin mit TOTP
const sa = await user("admin", "Vera Admin", password);
must(await admin.from("platform_admins").insert({ user_id: sa.id }), "Plattform-Admin");
const factor = must(await sa.client.auth.mfa.enroll({ factorType: "totp" }), "TOTP anlegen");
must(await sa.client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }), "TOTP bestätigen");

// Demo-Organisation: Enterprise ohne Stripe, damit keine Module gesperrt sind
const demo = must(await admin.from("organizations").select("id").eq("slug", "demo-coaching").single(), "Demo-Organisation (erst pnpm demo:seed)");
must(await sa.client.rpc("admin_grant_plan", { p_org: demo.id, p_plan: "enterprise", p_until: null, p_reason: "Screenshots Hilfe-Center (lokal)" }), "Enterprise vergeben");

// Steckbrief mit Foto (generiertes Platzhalterbild, keine echte Person)
const photo = await sharp({ create: { width: 640, height: 640, channels: 3, background: "#151515" } })
  .composite([{ input: Buffer.from(`<svg width="640" height="640" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CFAE5A"/><stop offset="1" stop-color="#6b5520"/></linearGradient></defs><circle cx="320" cy="320" r="230" fill="url(#g)"/><text x="320" y="370" font-family="Arial" font-size="150" font-weight="700" text-anchor="middle" fill="#080808">AD</text></svg>`) }])
  .webp({ quality: 85 }).toBuffer();
const photoPath = `${demo.id}/listing-${randomUUID()}.webp`;
must(await admin.storage.from("site-assets").upload(photoPath, photo, { contentType: "image/webp", upsert: true }), "Steckbrief-Foto");
await admin.from("coach_listings").delete().eq("organization_id", demo.id);
must(await admin.from("coach_listings").insert({ organization_id: demo.id, headline: "Krafttraining und Ernährung – online und im Studio", bio: "Ich begleite dich mit klaren Plänen, wöchentlichen Check-ins und ehrlichem Feedback. Fiktiver Demo-Steckbrief.", focus_areas: ["Kraftaufbau", "Abnehmen", "Ernährung"], languages: ["Deutsch", "English"], formats: ["online", "hybrid"], location_text: "Köln", open_slots: 4, photo_path: photoPath }), "Steckbrief");
must(await admin.from("coach_listings").update({ published: true }).eq("organization_id", demo.id), "Steckbrief einreichen");
must(await sa.client.rpc("admin_review_listing", { p_org: demo.id, p_approve: true, p_note: null }), "Steckbrief freigeben");

// Etwas mehr Leben im Coach-Bereich: Gruppe und Interessenten (fiktiv)
const demoClients = must(await admin.from("clients").select("id, first_name").eq("organization_id", demo.id), "Demo-Kunden");
await admin.from("client_groups").delete().eq("organization_id", demo.id);
const grp = must(await admin.from("client_groups").insert({ organization_id: demo.id, name: "Online-Kraft", color: "#CFAE5A" }).select("id").single(), "Gruppe");
must(await admin.from("client_group_members").insert(demoClients.filter((c) => ["Lena", "Tom"].includes(c.first_name)).map((c) => ({ group_id: grp.id, client_id: c.id, organization_id: demo.id }))), "Gruppenmitglieder");
await admin.from("leads").delete().eq("organization_id", demo.id);
must(await admin.from("leads").insert([
  { organization_id: demo.id, first_name: "Nina", last_name: "Fiktiv", email: "nina@demo.coachwerk.invalid", status: "new", source: "website" },
  { organization_id: demo.id, first_name: "Paul", last_name: "Probe", email: "paul@demo.coachwerk.invalid", status: "contacted", source: "instagram" },
  { organization_id: demo.id, first_name: "Elif", last_name: "Örnek", email: "elif@demo.coachwerk.invalid", status: "call_scheduled", source: "coach_finder" },
]), "Interessenten");

// Selbst-Trackerin
const jana = await user("jana", "Jana Beispiel", password, { self: true });
const org = must(await jana.client.rpc("create_personal_workspace"), "Persönlicher Bereich");
must(await sa.client.rpc("admin_grant_plan", { p_org: org, p_plan: "consumer_premium", p_until: null, p_reason: "Screenshots Hilfe-Center (lokal)" }), "Premium vergeben");
const me = must(await admin.from("clients").select("id").eq("organization_id", org).single(), "Eigene Kundenakte");

const ex = Object.fromEntries((must(await admin.from("exercises").select("id, slug, name_de").is("organization_id", null)
  .in("slug", ["back-squat", "bench-press", "deadlift", "pull-up", "overhead-press", "barbell-row"]), "Übungen")).map((e) => [e.slug, e]));
const days = [["back-squat", "bench-press", "barbell-row"], ["deadlift", "overhead-press", "pull-up"]];
for (let w = 6; w >= 1; w--) {
  for (const [k, list] of days.entries()) {
    const sessionId = randomUUID();
    const startedAt = at(-7 * w + k * 3, 18);
    must(await admin.from("workout_sessions").insert({ id: sessionId, organization_id: org, client_id: me.id, title: k === 0 ? "Oberkörper & Beine" : "Ziehen & Drücken", status: "completed", started_at: startedAt, finished_at: new Date(Date.parse(startedAt) + 50 * 60_000).toISOString(), perceived_exertion: 7 }), "Training");
    const sets = [];
    for (const [order, slug] of list.entries()) {
      const e = ex[slug]; if (!e) continue;
      const base = slug === "pull-up" ? null : ({ "back-squat": 50, "bench-press": 35, deadlift: 65, "overhead-press": 22.5, "barbell-row": 35 }[slug] + (6 - w) * 2.5);
      for (let s = 0; s < 3; s++) sets.push({ id: randomUUID(), session_id: sessionId, organization_id: org, client_id: me.id, exercise_id: e.id, exercise_name: e.name_de, planned_exercise_id: null, exercise_order: order, set_index: s, weight_kg: base, reps: slug === "pull-up" ? 6 : 8, rpe: 7 + (s === 2 ? 1 : 0), completed: true, completed_at: startedAt });
    }
    must(await admin.from("workout_sets").insert(sets), "Sätze");
  }
}
const weights = [];
for (let w = 42; w >= 0; w -= 3) weights.push({ id: randomUUID(), organization_id: org, client_id: me.id, metric_key: "weight", measured_on: day(-w), value: Math.round((66.8 - (42 - w) * 0.06 + (w % 2) * 0.2) * 10) / 10, created_by: jana.id });
weights.push({ id: randomUUID(), organization_id: org, client_id: me.id, metric_key: "waist", measured_on: day(-28), value: 74, created_by: jana.id });
weights.push({ id: randomUUID(), organization_id: org, client_id: me.id, metric_key: "waist", measured_on: day(-1), value: 72, created_by: jana.id });
must(await admin.from("body_measurements").insert(weights), "Messwerte");

const habits = [
  { id: randomUUID(), title: "2 Liter Wasser trinken", kind: "check", target_value: null, unit: null },
  { id: randomUUID(), title: "Schritte", kind: "count", target_value: 8000, unit: "Schritte" },
  { id: randomUUID(), title: "10 Minuten Mobility", kind: "check", target_value: null, unit: null },
];
must(await admin.from("habits").insert(habits.map((h) => ({ ...h, organization_id: org, client_id: me.id, start_date: day(-21), created_by: jana.id }))), "Gewohnheiten");
const logs = [];
for (let i = 20; i >= 1; i--) for (const [k, h] of habits.entries()) if ((i + k) % 4 !== 0) logs.push({ habit_id: h.id, log_date: day(-i), organization_id: org, client_id: me.id, value: h.kind === "count" ? 7000 + ((i * 37) % 4000) : 1 });
must(await admin.from("habit_logs").insert(logs), "Gewohnheitseinträge");

const acts = [["running", 32, 5.2], ["cycling", 55, 18.4], ["walking", 45, 4.1], ["running", 28, 4.8], ["swimming", 35, 1.2]];
must(await admin.from("activities").insert(acts.map(([type, min, km], i) => ({ id: randomUUID(), organization_id: org, client_id: me.id, activity_type: type, status: "completed", performed_on: day(-2 - i * 3), duration_min: min, distance_km: km, rpe: 6, created_by: jana.id }))), "Cardio");
must(await admin.from("activities").insert({ id: randomUUID(), organization_id: org, client_id: me.id, activity_type: "running", status: "planned", planned_date: day(2), target_duration_min: 30, target_distance_km: 5, created_by: jana.id }), "Geplante Aktivität");

await seedNutrition(admin, { org, clientId: me.id, userId: jana.id });
await mealPhoto(jana.client, org, me.id, jana.id, localDay(0), "lunch", "Bowl aus der Kantine", ["#c58b4a", "#3f8f3a", "#efe3c2"]);
await mealPhoto(jana.client, org, me.id, jana.id, localDay(0), "breakfast", null, ["#e8c77a", "#b23a48", "#f3ead2"]);

// Lena (Demo-Kundin) mit Coach-Kommentar – nur, wenn die Demo-Zugänge bekannt sind
if (process.env.DEMO_PASSWORD) {
  const signIn = async (email) => { const c = createClient(URL_, ANON, opts); must(await c.auth.signInWithPassword({ email, password: process.env.DEMO_PASSWORD }), `Anmeldung ${email}`); return c; };
  const lenaC = await signIn("kundin1@demo.coachwerk.invalid");
  const coachC = await signIn("coach@demo.coachwerk.invalid");
  const lenaUser = must(await lenaC.auth.getUser(), "Lena").user;
  const lena = must(await admin.from("clients").select("id").eq("organization_id", demo.id).eq("user_id", lenaUser.id).single(), "Lena-Akte");
  await admin.from("files").delete().eq("client_id", lena.id).eq("purpose", "meal_photo");
  const p1 = await mealPhoto(lenaC, demo.id, lena.id, lenaUser.id, localDay(0), "lunch", "Kantine, halbe Portion Reis", ["#c58b4a", "#3f8f3a", "#efe3c2"]);
  await mealPhoto(lenaC, demo.id, lena.id, lenaUser.id, localDay(-1), "dinner", null, ["#d9534f", "#5cb85c", "#f0e6c8"]);
  must(await coachC.from("meal_photo_comments").insert({ photo_id: p1, organization_id: demo.id, client_id: lena.id, body: "Super Proteinquelle! Nimm beim nächsten Mal noch eine Handvoll Gemüse dazu." }), "Coach-Kommentar");
  must(await lenaC.from("meal_photo_comments").insert({ photo_id: p1, organization_id: demo.id, client_id: lena.id, body: "Danke, mache ich!" }), "Antwort");
}

writeFileSync(".help-shots.json", JSON.stringify({ password, admin: { email: sa.email, secret: factor.totp.secret }, self: { email: jana.email }, demoOrg: demo.id }, null, 2));
console.log("Hilfe-Screenshot-Daten angelegt (lokal, fiktiv). Zugang in .help-shots.json (nicht einchecken).");
