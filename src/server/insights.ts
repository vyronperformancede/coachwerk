import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DayData, WeighIn } from "@/lib/insights/patterns";

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const berlinDay = (ts: string) => new Date(ts).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

/** Tagesdaten eines Kunden für Einblicke (RLS: eigener Kunde oder Coach mit Zugriff). */
export async function loadDayData(clientId: string, today: string, days = 60): Promise<{ days: DayData[]; weighIns: WeighIn[]; latest: Record<string, number> }> {
  const supabase = await createClient();
  const since = shift(today, -(days - 1));
  const [{ data: checks }, { data: rec }, { data: logs }, { data: water }, { data: sets }, { data: sessions }, { data: meas }] = await Promise.all([
    supabase.from("daily_checks").select("log_date, mood, energy, sleep").eq("client_id", clientId).gte("log_date", since),
    supabase.from("recovery_logs").select("log_date, sleep_minutes").eq("client_id", clientId).gte("log_date", since),
    supabase.from("nutrition_logs").select("log_date, kcal, protein_g").eq("client_id", clientId).gte("log_date", since).lte("log_date", today).limit(5000),
    supabase.from("water_logs").select("log_date, ml").eq("client_id", clientId).gte("log_date", since),
    supabase.from("workout_sets").select("weight_kg, reps, completed_at").eq("client_id", clientId).eq("completed", true).neq("set_type", "warmup")
      .gte("completed_at", `${since}T00:00:00Z`).limit(8000),
    supabase.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed").gte("finished_at", `${since}T00:00:00Z`),
    supabase.from("body_measurements").select("metric_key, measured_on, value").eq("client_id", clientId)
      .in("metric_key", ["weight", "waist", "hip", "chest", "thigh", "arm"]).order("measured_on", { ascending: true }).limit(2000),
  ]);
  const map = new Map<string, DayData>();
  for (let i = 0; i < days; i++) {
    const date = shift(since, i);
    map.set(date, { date, mood: null, energy: null, sleep: null, sleepMin: null, kcal: null, protein: null, volume: null, trained: false, waterMl: null });
  }
  for (const c of checks ?? []) { const d = map.get(c.log_date); if (d) Object.assign(d, { mood: c.mood, energy: c.energy, sleep: c.sleep }); }
  for (const r of rec ?? []) { const d = map.get(r.log_date); if (d) d.sleepMin = r.sleep_minutes; }
  for (const l of logs ?? []) {
    const d = map.get(l.log_date);
    if (!d) continue;
    d.kcal = (d.kcal ?? 0) + Number(l.kcal ?? 0);
    d.protein = (d.protein ?? 0) + Number(l.protein_g ?? 0);
  }
  for (const w of water ?? []) { const d = map.get(w.log_date); if (d) d.waterMl = w.ml; }
  for (const s of sets ?? []) {
    if (!s.completed_at || !s.weight_kg || !s.reps) continue;
    const d = map.get(berlinDay(s.completed_at));
    if (d) d.volume = (d.volume ?? 0) + Number(s.weight_kg) * s.reps;
  }
  for (const s of sessions ?? []) { const d = s.finished_at ? map.get(berlinDay(s.finished_at)) : undefined; if (d) d.trained = true; }
  const weighIns = (meas ?? []).filter((m) => m.metric_key === "weight").map((m) => ({ date: m.measured_on, kg: Number(m.value) }));
  const latest: Record<string, number> = {};
  for (const m of meas ?? []) latest[m.metric_key] = Number(m.value);
  return { days: [...map.values()], weighIns, latest };
}
