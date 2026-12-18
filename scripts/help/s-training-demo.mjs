// Beispieldaten für Runde 4 Training (Deload-Vorschlag, Trainingszeiten, Serien-Joker) bei einer Demo-Kundin
// (Hilfe-Screenshots und Funktionsvideos); nur lokal, fiktiv.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const day = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const monday = () => { const d = new Date(`${day(0)}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const HABIT = { de: "2 Liter Wasser", en: "2 litres of water", tr: "2 litre su" };

export async function seedSTraining(admin, { org, clientId, locale = "de" }) {
  // Deload: letzte zwei abgeschlossene Wochen sehr anstrengend (RPE 9), keine frühere Entlastung
  must(await admin.from("training_deloads").delete().eq("client_id", clientId), "deload delete");
  const mon = monday();
  const twoWeeksBack = new Date(Date.parse(`${mon}T00:00:00Z`) - 14 * 86_400_000).toISOString();
  must(await admin.from("workout_sessions").update({ perceived_exertion: 9 }).eq("client_id", clientId).eq("status", "completed")
    .gte("finished_at", twoWeeksBack).lt("finished_at", `${mon}T00:00:00Z`), "rpe");
  // Trainingszeiten (Mo, Mi, Fr 18:30, 60 Min.)
  must(await admin.from("training_schedules").delete().eq("client_id", clientId), "schedule delete");
  must(await admin.from("training_schedules").insert({ client_id: clientId, organization_id: org, weekdays: [0, 2, 4], start_time: "18:30", minutes: 60 }), "schedule");
  // Serien-Joker: Gewohnheit mit Serie, gestern verpasst
  const title = HABIT[locale] ?? HABIT.de;
  for (const t of Object.values(HABIT)) must(await admin.from("habits").delete().eq("client_id", clientId).eq("title", t), "habit delete");
  const habit = randomUUID();
  must(await admin.from("habits").insert({ id: habit, organization_id: org, client_id: clientId, title, kind: "check", frequency: "daily", weekdays: [], start_date: day(-21), streaks_enabled: true }), "habit");
  const logs = [];
  for (let i = 2; i <= 14; i++) logs.push({ organization_id: org, client_id: clientId, habit_id: habit, log_date: day(-i), value: 1 });
  must(await admin.from("habit_logs").insert(logs), "habit logs");
  return { habit };
}
