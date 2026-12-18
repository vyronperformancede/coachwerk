import "server-only";
import { createClient } from "@/lib/supabase/server";
import { deloadAdvice, mondayOf, type DeloadReason, type DeloadWeek } from "@/lib/workout/deload";
import { recoveryHistory, type RecoveryLog } from "@/lib/recovery/score";

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Nach „Nicht jetzt“ bleibt der Vorschlag so lange still. */
export const DELOAD_QUIET_DAYS = 14;
export const DELOAD_DAYS = 7;

export type DeloadState =
  | { kind: "active"; id: string; endDate: string }
  | { kind: "suggest"; reasons: DeloadReason[]; streak: number }
  | null;

/**
 * Deload-Vorschlag: aktive Entlastungswoche, sonst Vorschlag aus den letzten 8 Wochen
 * (Trainings, Volumen, RPE) und roten Tagen der Erholungsampel. Nichts, wenn kürzlich abgelehnt.
 */
export async function loadDeloadState(clientId: string, today: string, recoveryLogs: RecoveryLog[] | null): Promise<DeloadState> {
  const supabase = await createClient();
  const { data: last } = await supabase.from("training_deloads").select("id, status, start_date, end_date, updated_at")
    .eq("client_id", clientId).order("start_date", { ascending: false }).limit(5);
  const active = (last ?? []).find((d) => d.status === "active" && d.start_date <= today && d.end_date >= today);
  if (active) return { kind: "active", id: active.id, endDate: active.end_date };
  const quietSince = addDays(today, -DELOAD_QUIET_DAYS);
  if ((last ?? []).some((d) => d.status === "dismissed" && d.updated_at.slice(0, 10) >= quietSince)) return null;
  // Entlastung gerade erst vorbei → keine neue Empfehlung
  if ((last ?? []).some((d) => d.status !== "dismissed" && d.end_date >= addDays(today, -21))) return null;

  const thisMonday = mondayOf(today);
  const from = addDays(thisMonday, -8 * 7);
  const { data: sessions } = await supabase.from("workout_sessions").select("id, finished_at, perceived_exertion")
    .eq("client_id", clientId).eq("status", "completed").gte("finished_at", `${from}T00:00:00Z`).lt("finished_at", `${thisMonday}T00:00:00Z`).limit(200);
  if (!sessions?.length) return null;
  const { data: sets } = await supabase.from("workout_sets").select("session_id, weight_kg, reps")
    .eq("client_id", clientId).eq("completed", true).neq("set_type", "warmup").in("session_id", sessions.map((s) => s.id)).limit(5000);
  const vol = new Map<string, number>();
  for (const s of sets ?? []) vol.set(s.session_id, (vol.get(s.session_id) ?? 0) + Number(s.weight_kg ?? 0) * (s.reps ?? 0));
  const weeks: DeloadWeek[] = Array.from({ length: 8 }, (_, i) => ({ week: addDays(from, i * 7), sessions: 0, volume: 0, rpe: null }));
  const rpes = new Map<string, number[]>();
  for (const s of sessions) {
    const w = weeks.find((x) => x.week === mondayOf(s.finished_at!.slice(0, 10)));
    if (!w) continue;
    w.sessions++;
    w.volume += vol.get(s.id) ?? 0;
    if (s.perceived_exertion != null) rpes.set(w.week, [...(rpes.get(w.week) ?? []), s.perceived_exertion]);
  }
  for (const w of weeks) { const r = rpes.get(w.week); if (r?.length) w.rpe = r.reduce((a, b) => a + b, 0) / r.length; }
  const redDays = recoveryLogs ? recoveryHistory(recoveryLogs, addDays(today, -1), 7).filter((d) => d.light === "red").length : 0;
  const lastDeload = (last ?? []).find((d) => d.status !== "dismissed");
  const weeksSinceDeload = lastDeload ? Math.floor((Date.parse(today) - Date.parse(lastDeload.end_date)) / (7 * DAY)) : null;
  const advice = deloadAdvice({ weeks, redDays, weeksSinceDeload });
  return advice.suggest ? { kind: "suggest", reasons: advice.reasons, streak: advice.streak } : null;
}

/** Aktive Entlastungswoche heute? (für den Tracker) */
export async function activeDeload(clientId: string, today: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("training_deloads").select("id").eq("client_id", clientId).eq("status", "active")
    .lte("start_date", today).gte("end_date", today).limit(1);
  return !!data?.length;
}
