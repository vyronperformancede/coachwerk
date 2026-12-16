// Beispieldaten für das Wochen-Video (Hilfe-Screenshots, Funktionsvideos): Jana bekommt in der Vorwoche
// (Mo–So, Europe/Berlin) zwei zusätzliche Trainings mit neuen Bestwerten, zwei Läufe, ein Abzeichen und
// eine Gewichtsmessung am Wochenende. Nur lokal, wiederholbar (alte Beispieldaten werden ersetzt).
// Aufruf: node scripts/help/week-recap-demo.mjs   (liest .env.local und .help-shots.json)
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const TITLE = "Wochen-Demo";

function berlinToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
}
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function lastMonday(today) {
  const wd = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, -wd - 7);
}

export async function seedWeekRecap(sb, { email }) {
  const { data: users } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const user = users.users.find((u) => u.email === email);
  if (!user) throw new Error(`Konto ${email} fehlt (zuerst pnpm help:seed)`);
  const me = must(await sb.from("clients").select("id, organization_id").eq("user_id", user.id).limit(1).single(), "Kundenakte");
  const org = me.organization_id;
  const monday = lastMonday(berlinToday());

  // Alte Beispieldaten entfernen
  await sb.from("workout_sessions").delete().eq("client_id", me.id).eq("title", TITLE);
  await sb.from("activities").delete().eq("client_id", me.id).eq("notes", TITLE);

  const ex = Object.fromEntries((must(await sb.from("exercises").select("id, slug, name_de").is("organization_id", null)
    .in("slug", ["back-squat", "bench-press", "deadlift"]), "Übungen")).map((e) => [e.slug, e]));
  const plan = [
    [1, { "bench-press": 52.5, "back-squat": 72.5 }],
    [5, { deadlift: 92.5, "bench-press": 47.5 }],
  ];
  for (const [offset, loads] of plan) {
    const id = randomUUID();
    const startedAt = `${addDays(monday, offset)}T17:00:00Z`;
    must(await sb.from("workout_sessions").insert({ id, organization_id: org, client_id: me.id, title: TITLE, status: "completed", started_at: startedAt,
      finished_at: new Date(Date.parse(startedAt) + 62 * 60_000).toISOString(), perceived_exertion: 8 }), "Training");
    const sets = [];
    Object.entries(loads).forEach(([slug, kg], order) => {
      const e = ex[slug];
      if (!e) return;
      for (let s = 0; s < 4; s++) sets.push({ id: randomUUID(), session_id: id, organization_id: org, client_id: me.id, exercise_id: e.id, exercise_name: e.name_de,
        exercise_order: order, set_index: s, weight_kg: kg, reps: s === 3 ? 5 : 6, rpe: 8, completed: true, completed_at: startedAt });
    });
    must(await sb.from("workout_sets").insert(sets), "Sätze");
  }

  must(await sb.from("activities").insert([[2, 34, 6.1], [6, 52, 9.4]].map(([d, min, km]) => ({
    id: randomUUID(), organization_id: org, client_id: me.id, activity_type: "running", status: "completed", performed_on: addDays(monday, d),
    duration_min: min, distance_km: km, rpe: 6, notes: TITLE, created_by: user.id,
  }))), "Läufe");

  // Gewicht: letzte Messung vor der Woche + Sonntag (−0,8)
  await sb.from("body_measurements").delete().eq("client_id", me.id).eq("metric_key", "weight").gte("measured_on", addDays(monday, -1)).lte("measured_on", addDays(monday, 6));
  must(await sb.from("body_measurements").insert([[-1, 65.9], [6, 65.1]].map(([d, v]) => ({
    id: randomUUID(), organization_id: org, client_id: me.id, metric_key: "weight", measured_on: addDays(monday, d), value: v, created_by: user.id,
  }))), "Gewicht");

  const def = (await sb.from("achievement_definitions").select("key").order("sort_order").limit(1).single()).data;
  if (def) await sb.from("client_achievements").upsert({ client_id: me.id, organization_id: org, achievement_key: def.key, unlocked_at: `${addDays(monday, 3)}T18:00:00Z` });
  return { monday, clientId: me.id };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const r = await seedWeekRecap(sb, { email: cfg.self.email });
  console.log(`Wochen-Video-Beispieldaten angelegt (Woche ab ${r.monday}).`);
}
