// Beispieldaten für den Trainings-Kompass (Muskelkater, Beschwerden, Kraftziel, Morgen-Trainings)
// für Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv.
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const NOTE = { de: "Knie links nach dem Laufen", en: "Left knee after running", tr: "Koşudan sonra sol diz" };
const dayOf = (iso) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const plus = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function seedCompass(admin, { org, clientId, locale = "de", sorenessToday = true }) {
  const sessions = must(await admin.from("workout_sessions").select("id, started_at, finished_at").eq("client_id", clientId).eq("status", "completed")
    .order("started_at"), "sessions");
  // Die ältesten 5 Einheiten auf 7 Uhr morgens legen, damit die beste Trainingszeit etwas zu vergleichen hat
  for (const s of sessions.slice(0, 5)) {
    const d = dayOf(s.started_at);
    const len = Date.parse(s.finished_at) - Date.parse(s.started_at);
    const start = new Date(`${d}T06:00:00Z`);
    must(await admin.from("workout_sessions").update({ started_at: start.toISOString(), finished_at: new Date(start.getTime() + len).toISOString() }).eq("id", s.id), "shift");
  }
  // Muskelkater 1–2 Tage nach Bein- bzw. Oberkörpertagen
  const sets = must(await admin.from("workout_sets").select("session_id, exercises(primary_muscle)").eq("client_id", clientId).eq("completed", true).limit(2000), "sets");
  const muscles = new Map();
  for (const x of sets) {
    const m = x.exercises?.primary_muscle;
    if (m) muscles.set(x.session_id, new Set([...(muscles.get(x.session_id) ?? []), m]));
  }
  const fresh = must(await admin.from("workout_sessions").select("id, started_at").eq("client_id", clientId).eq("status", "completed"), "sessions2");
  const logs = new Map();
  for (const s of fresh) {
    const ms = muscles.get(s.id) ?? new Set();
    const d = plus(dayOf(s.started_at), 1);
    const lv = logs.get(d) ?? {};
    if (ms.has("quadriceps")) lv.quadriceps = 3;
    if (ms.has("chest")) lv.chest = Math.max(lv.chest ?? 0, 1);
    if (ms.has("shoulders")) lv.shoulders = 2;
    if (ms.has("back")) lv.back = Math.max(lv.back ?? 0, 1);
    logs.set(d, lv);
  }
  const today = berlinDay(0);
  if (sorenessToday) logs.set(today, { quadriceps: 2, glutes: 2 }); else logs.delete(today);
  must(await admin.from("soreness_logs").delete().eq("client_id", clientId), "clear soreness");
  const rows = [...logs.entries()].filter(([d]) => d <= today).map(([log_date, levels]) => ({ organization_id: org, client_id: clientId, log_date, levels }));
  if (rows.length) must(await admin.from("soreness_logs").insert(rows), "soreness");
  must(await admin.from("body_limits").upsert({ organization_id: org, client_id: clientId, areas: ["knee"], note: NOTE[locale] ?? NOTE.de }, { onConflict: "client_id" }), "limits");
  const squat = must(await admin.from("exercises").select("id").eq("slug", "back-squat").is("organization_id", null).maybeSingle(), "squat");
  const bench = must(await admin.from("exercises").select("id").eq("slug", "bench-press").is("organization_id", null).maybeSingle(), "bench");
  must(await admin.from("strength_targets").delete().eq("client_id", clientId), "clear targets");
  must(await admin.from("strength_targets").insert([
    ...(squat ? [{ organization_id: org, client_id: clientId, exercise_id: squat.id, target_kg: 92.5 }] : []),
    ...(bench ? [{ organization_id: org, client_id: clientId, exercise_id: bench.id, target_kg: 70 }] : []),
  ]), "targets");
}
