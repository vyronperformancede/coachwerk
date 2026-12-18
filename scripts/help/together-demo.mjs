// Beispieldaten für „Gemeinsam“: Trainingspartner (laufende Einheit mit Sätzen) und Wochen-Liga der Selbst-Trackerin.
// Fiktive Mitspieler mit eigenen persönlichen Bereichen, nur lokal, wiederholbar.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const PARTNERS = [["mia", "Mia Kaya"], ["tom", "Tom Sander"]];
const PLAYERS = [["Kraftpaket", 7], ["RunRiaRun", 5], ["IronMo", 4], ["Lisa_lift", 3], ["Squatzilla", 3], ["Frühsportler", 2], ["Nina_fit", 1], ["Couchkiller", 1], ["Leo23", 0]];

export async function findUser(sb, email) {
  for (let page = 1; page < 50; page++) {
    const { data } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    const u = data?.users?.find((x) => x.email === email);
    if (u) return u;
    if (!data?.users?.length || data.users.length < 1000) return null;
  }
  return null;
}

async function selfUser(sb, { url, anon, password, domain }, label, name) {
  const email = `${label}@${domain}`;
  let u = await findUser(sb, email);
  if (!u) u = must(await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }), `Konto ${label}`).user;
  else must(await sb.auth.admin.updateUserById(u.id, { password }), `Passwort ${label}`);
  must(await sb.from("profiles").update({ account_type: "self", full_name: name }).eq("id", u.id), "Kontoart");
  let client = (await sb.from("clients").select("id, organization_id, organizations!inner(kind)").eq("user_id", u.id).eq("organizations.kind", "personal").maybeSingle()).data;
  if (!client) {
    const c = createClient(url, anon, opts);
    must(await c.auth.signInWithPassword({ email, password }), `Anmeldung ${label}`);
    const org = must(await c.rpc("create_personal_workspace"), "Persönlicher Bereich");
    client = must(await sb.from("clients").select("id, organization_id").eq("organization_id", org).single(), "Kundenakte");
  }
  return { id: u.id, clientId: client.id, org: client.organization_id };
}

async function session(sb, p, { status, startedAgoMin, title, sets = [] }) {
  const id = randomUUID();
  const started = new Date(Date.now() - startedAgoMin * 60_000);
  must(await sb.from("workout_sessions").insert({ id, organization_id: p.org, client_id: p.clientId, title, status, started_at: started.toISOString(),
    finished_at: status === "completed" ? new Date(started.getTime() + 55 * 60_000).toISOString() : null }), "Einheit");
  for (const [i, [name, idx, kg, reps]] of sets.entries()) {
    must(await sb.from("workout_sets").insert({ id: randomUUID(), session_id: id, organization_id: p.org, client_id: p.clientId, exercise_name: name,
      exercise_order: i < 3 ? 0 : 1, set_index: idx, weight_kg: kg, reps, completed: true,
      completed_at: new Date(started.getTime() + (i + 1) * 3 * 60_000).toISOString() }), "Satz");
  }
}

export async function seedTogether(sb, { org, clientId, userId, url, anon, password, domain, locale = "de" }) {
  const ctx = { url, anon, password, domain };
  const names = locale === "en" ? { push: "Push day", legs: "Legs", bench: "Bench press", incline: "Incline dumbbell press" }
    : locale === "tr" ? { push: "İtiş günü", legs: "Bacak", bench: "Bench press", incline: "Eğimli dambıl press" }
    : { push: "Push-Tag", legs: "Beine", bench: "Bankdrücken", incline: "Schrägbankdrücken" };
  // Trainingspartner
  await sb.from("training_partners").delete().or(`user_a.eq.${userId},user_b.eq.${userId}`);
  const partners = [];
  for (const [label, name] of PARTNERS) partners.push(await selfUser(sb, ctx, `partner-${label}`, name));
  for (const p of partners) {
    await sb.from("workout_sessions").delete().eq("client_id", p.clientId);
    const [x, y] = [userId, p.id].sort();
    must(await sb.from("training_partners").insert({ user_a: x, user_b: y, created_at: new Date(Date.now() - 12 * DAY).toISOString() }), "Partner");
  }
  const [mia, tom] = partners;
  await session(sb, mia, { status: "in_progress", startedAgoMin: 24, title: names.push, sets: [
    [names.bench, 0, 40, 10], [names.bench, 1, 45, 8], [names.bench, 2, 45, 8], [names.incline, 0, 14, 12], [names.incline, 1, 14, 10],
  ] });
  for (const d of [1, 3, 5]) await session(sb, mia, { status: "completed", startedAgoMin: d * 1440 + 120, title: names.push });
  await session(sb, tom, { status: "completed", startedAgoMin: 1440 + 300, title: names.legs });
  await session(sb, tom, { status: "completed", startedAgoMin: 4 * 1440, title: names.legs });
  must(await sb.from("partner_invites").upsert({ user_id: userId, code: "K7M2Q9XA" }), "Code");

  // Wochen-Liga (offene Liga der Selbst-Tracker, Stufe Silber)
  const monday = (() => { const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Berlin" })); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(10, 0, 0, 0); return d; })();
  await sb.from("league_members").delete().is("pool_org", null);
  must(await sb.from("league_members").insert({ user_id: userId, client_id: clientId, organization_id: org, pool_org: null, tier: 2, group_no: 0, nickname: "JanaPower",
    joined_at: new Date(Date.now() - 20 * DAY).toISOString() }), "Liga Jana");
  for (const [i, [nick, n]] of PLAYERS.entries()) {
    const p = await selfUser(sb, ctx, `liga-${i + 1}`, `Liga ${i + 1}`);
    await sb.from("workout_sessions").delete().eq("client_id", p.clientId);
    for (let k = 0; k < n; k++) {
      const ago = Math.max(5, Math.round((Date.now() - monday.getTime()) / 60_000) - k * 600 - 60);
      await session(sb, p, { status: "completed", startedAgoMin: ago, title: "Training" });
    }
    must(await sb.from("league_members").insert({ user_id: p.id, client_id: p.clientId, organization_id: p.org, pool_org: null, tier: 2, group_no: 0, nickname: nick,
      joined_at: new Date(Date.now() - 20 * DAY).toISOString() }), "Liga Mitspieler");
  }
  // Letzte Woche: Aufstieg aus Bronze
  const prev = new Date(monday.getTime() - 7 * DAY).toLocaleDateString("en-CA");
  await sb.from("league_results").delete().eq("user_id", userId);
  must(await sb.from("league_results").insert({ week_start: prev, user_id: userId, tier: 1, points: 185, rank: 2, group_size: 14, outcome: "up" }), "Ergebnis");
}
