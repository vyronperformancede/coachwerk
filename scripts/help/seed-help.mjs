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
import { seedNutritionGoals } from "./nutrition-goals-demo.mjs";
import { seedInsights } from "./insights-demo.mjs";
import { seedCompass } from "./compass-demo.mjs";
import { seedEveryday } from "./everyday-demo.mjs";
import { seedEverydayMore } from "./everyday-more-demo.mjs";
import { seedTogether } from "./together-demo.mjs";
import { seedGymTools } from "./gym-tools-demo.mjs";
import { seedAdminOps } from "./admin-ops-demo.mjs";
import { seedAdminGrowth } from "./admin-growth-demo.mjs";
import { seedCoachTools } from "./coach-tools-demo.mjs";
import { seedCoachGrowth } from "./coach-growth-demo.mjs";
import { seedNutriTools } from "./nutri-tools-demo.mjs";
import { seedNutriExtra } from "./nutri-extra-demo.mjs";
import { seedHabitPlans } from "./habit-plans-demo.mjs";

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

// Schalter für Selbst-Tracker, Empfehlungen, „Coach finden“ und Passkeys (lokal)
must(await admin.from("feature_flags").upsert([
  { key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: true },
  { key: "referral.program", description: "Empfehlungsprogramm", enabled: true },
  { key: "auth.passkey", description: "Anmeldung mit Passkey", enabled: true },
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
must(await admin.from("coach_listings").insert({ organization_id: demo.id, headline: "Krafttraining und Ernährung – online und im Studio", bio: "Ich begleite dich mit klaren Plänen, wöchentlichen Check-ins und ehrlichem Feedback. Fiktiver Demo-Steckbrief.", focus_areas: ["Kraftaufbau", "Abnehmen", "Ernährung"], languages: ["Deutsch", "English"], formats: ["online", "hybrid"], location_text: "Köln", open_slots: 4, price_from: 89, photo_path: photoPath }), "Steckbrief");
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

// Community mit Fotos/Video und Rundnachrichten (fiktiv). Anmeldung der Demo-Konten per Einmal-Link, ohne Passwort.
async function demoSession(email) {
  const link = must(await admin.auth.admin.generateLink({ type: "magiclink", email }), `Einmal-Link ${email}`);
  const c = createClient(URL_, ANON, opts);
  must(await c.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token }), `Anmeldung ${email}`);
  return c;
}
const coachC = await demoSession("coach@demo.coachwerk.invalid");
const lenaC = await demoSession("kundin1@demo.coachwerk.invalid");
const tomC = await demoSession("kunde2@demo.coachwerk.invalid");
const scene = (sky, ground, extra) => `<svg width="1600" height="1200" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#s)"/>${extra}<path d="M0 860 Q400 760 800 840 T1600 800 V1200 H0Z" fill="${ground}"/></svg>`;
const IMAGES = {
  sunrise: scene(["#f6c66b", "#e07a4f"], "#3d2f25", `<circle cx="1100" cy="700" r="170" fill="#ffe2a0"/><path d="M0 900 Q500 780 900 880 T1600 860 V1200 H0Z" fill="#5a4535"/><path d="M700 1200 C760 1050 880 960 1010 880" stroke="#d9c2a0" stroke-width="38" fill="none" stroke-linecap="round"/>`),
  gym: `<svg width="1600" height="1200" xmlns="http://www.w3.org/2000/svg"><rect width="1600" height="1200" fill="#1b1b1d"/><rect y="860" width="1600" height="340" fill="#2a2a2c"/><rect x="300" y="560" width="1000" height="26" rx="13" fill="#bdbdbd"/>${[260, 1240].map((x) => `<rect x="${x}" y="430" width="70" height="290" rx="12" fill="#CFAE5A"/><rect x="${x + (x < 800 ? 75 : -45)}" y="470" width="40" height="210" rx="10" fill="#8f7638"/>`).join("")}<rect x="120" y="120" width="1360" height="10" fill="#333"/></svg>`,
  bowl: scene(["#f3efe6", "#e6dfcf"], "#d9cfb8", `<ellipse cx="800" cy="640" rx="430" ry="300" fill="#ffffff"/><ellipse cx="800" cy="610" rx="370" ry="240" fill="#f4e3c3"/><circle cx="680" cy="560" r="70" fill="#d1495b"/><circle cx="820" cy="520" r="55" fill="#3a6ea5"/><circle cx="930" cy="610" r="65" fill="#9bc53d"/><circle cx="740" cy="680" r="50" fill="#f2a541"/>`),
};
const jpeg = async (svg) => sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
const space = must(await admin.from("community_spaces").select("id").eq("organization_id", demo.id).eq("name", "Alle Kunden").maybeSingle(), "Bereich lesen")?.id
  ?? must(await admin.from("community_spaces").insert({ organization_id: demo.id, name: "Alle Kunden", description: "Austausch, Erfolge und Fragen – fiktive Demo.", posting: "all" }).select("id").single(), "Bereich").id;
must(await admin.from("community_settings").upsert({ organization_id: demo.id, rules: "1. Respektvoller Umgang.\n2. Keine Werbung.\n3. Keine medizinischen Ratschläge." }), "Community-Regeln");
const lenaUser = must(await lenaC.auth.getUser(), "Lena").user, tomUser = must(await tomC.auth.getUser(), "Tom").user;
must(await admin.from("community_profiles").upsert([
  { organization_id: demo.id, user_id: lenaUser.id, display_name: "Lena M." }, { organization_id: demo.id, user_id: tomUser.id, display_name: "Tom B." },
]), "Community-Profile");
await admin.from("community_posts").delete().eq("space_id", space);
async function mediaPost(c, body, files) {
  const postId = randomUUID();
  must(await c.from("community_posts").insert({ id: postId, space_id: space, organization_id: demo.id, author_name: "-", body }), "Beitrag");
  for (const f of files) {
    const id = randomUUID(), path = `${demo.id}/${space}/${id}.${f.ext}`;
    must(await c.from("community_media").insert({ id, organization_id: demo.id, space_id: space, uploaded_by: (await c.auth.getUser()).data.user.id, kind: f.kind, path, mime_type: f.mime, size_bytes: f.data.length, width: f.w ?? null, height: f.h ?? null }), "Medium");
    must(await c.storage.from("community-media").upload(path, f.data, { contentType: f.mime }), "Medium hochladen");
    must(await c.from("community_media").update({ status: "ready" }).eq("id", id), "Medium prüfen");
    must(await c.from("community_media").update({ post_id: postId }).eq("id", id), "Medium anhängen");
  }
  return postId;
}
const img = async (k) => ({ kind: "image", mime: "image/jpeg", ext: "jpg", data: await jpeg(IMAGES[k]), w: 1600, h: 1200 });
await mediaPost(coachC, "Neue Woche, neuer Fokus: Technik vor Gewicht. Teilt eure Trainingsfotos!", [await img("gym")]);
const lenaPost = await mediaPost(lenaC, "Erster 10-km-Lauf geschafft – Sonnenaufgang inklusive.", [await img("sunrise"), await img("bowl")]);
must(await tomC.from("community_comments").insert({ post_id: lenaPost, organization_id: demo.id, author_name: "-", body: "Stark, Glückwunsch!" }), "Kommentar");
must(await tomC.from("community_reactions").insert({ post_id: lenaPost, user_id: tomUser.id, organization_id: demo.id, kind: "fire" }), "Reaktion");
// Kurzes Video (aus dem Sonnenaufgangsbild, sanfter Zoom) – nur wenn ffmpeg vorhanden ist
try {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync: rf } = await import("node:fs");
  const dir = mkdtempSync("/tmp/cw-video-");
  writeFileSync(`${dir}/in.jpg`, await jpeg(IMAGES.sunrise));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", `${dir}/in.jpg`, "-vf", "scale=1280:960,zoompan=z='min(zoom+0.0015,1.2)':d=90:s=960x720,format=yuv420p", "-t", "3", "-r", "30", "-c:v", "libx264", "-movflags", "+faststart", `${dir}/out.mp4`]);
  await mediaPost(tomC, "Kurzes Video vom Lauftreff heute Morgen.", [{ kind: "video", mime: "video/mp4", ext: "mp4", data: rf(`${dir}/out.mp4`) }]);
} catch { console.warn("Hinweis: ffmpeg fehlt – Community-Video übersprungen."); }

await admin.from("message_broadcasts").delete().eq("organization_id", demo.id);
must(await coachC.rpc("create_broadcast", { p_org: demo.id, p_body: "Hallo {name}, denk an deinen Check-in bis Sonntag. Ich freue mich auf dein Update!", p_audience: "all", p_group: null, p_scheduled_at: null }), "Rundnachricht");
must(await coachC.rpc("create_broadcast", { p_org: demo.id, p_body: "Lauftreff übermorgen um 9 Uhr am Stadtpark – wer ist dabei?", p_audience: "group", p_group: grp.id, p_scheduled_at: at(2, 7) }), "Geplante Rundnachricht");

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
await seedHabitPlans(admin, { org, clientId: me.id });

const acts = [["running", 32, 5.2], ["cycling", 55, 18.4], ["walking", 45, 4.1], ["running", 28, 4.8], ["swimming", 35, 1.2]];
must(await admin.from("activities").insert(acts.map(([type, min, km], i) => ({ id: randomUUID(), organization_id: org, client_id: me.id, activity_type: type, status: "completed", performed_on: day(-2 - i * 3), duration_min: min, distance_km: km, rpe: 6, created_by: jana.id }))), "Cardio");
must(await admin.from("activities").insert({ id: randomUUID(), organization_id: org, client_id: me.id, activity_type: "running", status: "planned", planned_date: day(2), target_duration_min: 30, target_distance_km: 5, created_by: jana.id }), "Geplante Aktivität");

await seedNutrition(admin, { org, clientId: me.id, userId: jana.id });
await seedNutritionGoals(admin, { org, clientId: me.id, userId: jana.id });
await seedInsights(admin, { org, clientId: me.id, plateau: true });
await seedCompass(admin, { org, clientId: me.id });
await seedEveryday(admin, { org, clientId: me.id });
await seedEverydayMore(admin, { org, clientId: me.id, userId: jana.id });
await seedTogether(admin, { org, clientId: me.id, userId: jana.id, url: URL_, anon: ANON, password, domain: DOMAIN });
await seedAdminOps(admin, { url: URL_, anon: ANON, password, domain: DOMAIN });
await seedAdminGrowth(admin, { domain: DOMAIN, selfUserId: jana.id });
await seedNutriTools(admin, { org, clientId: me.id });
await seedGymTools(admin, { org, clientId: me.id });
await seedNutriExtra(admin, { org, clientId: me.id });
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
  const coachUser = must(await coachC.auth.getUser(), "Coach").user;
  await seedNutritionGoals(admin, { org: demo.id, clientId: lena.id, userId: coachUser.id, byStaff: true, activeFast: false, kcal: 1900, suggested: 1800 });
  await seedCoachTools(admin, { org: demo.id, clientId: lena.id, coachUserId: coachUser.id, today: localDay(0) });
  await seedCoachGrowth(admin, { org: demo.id });
}

writeFileSync(".help-shots.json", JSON.stringify({ password, admin: { email: sa.email, secret: factor.totp.secret }, self: { email: jana.email }, demoOrg: demo.id }, null, 2));
console.log("Hilfe-Screenshot-Daten angelegt (lokal, fiktiv). Zugang in .help-shots.json (nicht einchecken).");
