import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { EFFORT_DISTANCES, EFFORT_KEYS, RACE_DISTANCES, RACE_KEYS, predictRace, type Effort, type EffortKey, type RaceKey } from "@/lib/running/pace";
import { addDays, generatePlan, mondayOf, paceTargets, sessionStatuses, type Level, type PaceTargets, type PlanSession, type SessionStatus } from "@/lib/running/plans";

type DB = SupabaseClient<Database>;

/** Laufarten, die in Lauf-Statistiken zählen. */
export const RUN_TYPES = ["running", "treadmill"] as const;

const RUN_COLUMNS = "id, activity_type, performed_on, duration_min, duration_s, distance_km, avg_heart_rate, max_heart_rate, elevation_gain_m, rpe, notes, run_kind, source, best_efforts, running_plan_id, plan_session";

export interface RunRow {
  id: string; activity_type: string; performed_on: string; durationS: number; distanceM: number;
  avg_heart_rate: number | null; max_heart_rate: number | null; elevation_gain_m: number | null; rpe: number | null; notes: string | null;
  run_kind: string | null; source: string; best_efforts: Partial<Record<EffortKey, number>>; running_plan_id: string | null; plan_session: string | null;
}

export interface RunningPlanRow {
  id: string; race: RaceKey; level: Level; race_date: string; race_name: string | null; days: number[]; long_day: number;
  goal_time_s: number | null; created_by: string | null;
}

type RawRun = { [K in keyof Database["public"]["Tables"]["activities"]["Row"]]?: Database["public"]["Tables"]["activities"]["Row"][K] };

export function toRun(a: RawRun): RunRow {
  const durationS = a.duration_s ?? Math.round(Number(a.duration_min ?? 0) * 60);
  const be = (a.best_efforts && typeof a.best_efforts === "object" && !Array.isArray(a.best_efforts) ? a.best_efforts : {}) as Record<string, unknown>;
  const best: Partial<Record<EffortKey, number>> = {};
  for (const k of EFFORT_KEYS) if (typeof be[k] === "number" && (be[k] as number) > 0) best[k] = be[k] as number;
  return {
    id: a.id!, activity_type: a.activity_type!, performed_on: a.performed_on!, durationS, distanceM: Math.round(Number(a.distance_km ?? 0) * 1000),
    avg_heart_rate: a.avg_heart_rate ?? null, max_heart_rate: a.max_heart_rate ?? null, elevation_gain_m: a.elevation_gain_m ?? null,
    rpe: a.rpe ?? null, notes: a.notes ?? null, run_kind: a.run_kind ?? null, source: a.source ?? "manual", best_efforts: best,
    running_plan_id: a.running_plan_id ?? null, plan_session: a.plan_session ?? null,
  };
}

export async function loadRunningPlan(supabase: DB, clientId: string): Promise<RunningPlanRow | null> {
  const { data } = await supabase.from("running_plans")
    .select("id, race, level, race_date, race_name, days, long_day, goal_time_s, created_by").eq("client_id", clientId).maybeSingle();
  if (!data) return null;
  return { ...data, race: data.race as RaceKey, level: data.level as Level, days: data.days.map(Number) };
}

export interface PlanView {
  plan: RunningPlanRow;
  sessions: PlanSession[];
  statuses: Map<string, SessionStatus>;
  paces: PaceTargets | null;
  /** Quelle der Zieltempos: eigene Zielzeit oder Prognose aus bisherigen Läufen */
  paceSource: "goal" | "prediction" | null;
  /** Zielzeit bzw. Prognose (s), aus der die Tempos stammen */
  paceBaseS: number | null;
  currentWeek: number;
  totalWeeks: number;
}

export function buildPlanView(plan: RunningPlanRow, runs: readonly RunRow[], today: string, predictedS: number | null): PlanView {
  const sessions = generatePlan({ race: plan.race, level: plan.level, raceDate: plan.race_date, days: plan.days, longDay: plan.long_day });
  const linked = new Map<string, string>();
  for (const r of runs) if (r.running_plan_id === plan.id && r.plan_session) linked.set(r.plan_session, r.id);
  const goal = plan.goal_time_s ?? predictedS;
  const totalWeeks = Math.max(...sessions.map((s) => s.week));
  const first = mondayOf(sessions[0].date);
  const currentWeek = Math.min(totalWeeks, Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / (7 * 86400000)) + 1));
  return {
    plan, sessions, statuses: sessionStatuses(sessions, linked, today),
    paces: goal ? paceTargets(plan.race, goal) : null,
    paceSource: plan.goal_time_s ? "goal" : predictedS ? "prediction" : null,
    paceBaseS: goal,
    currentWeek, totalWeeks,
  };
}

export interface RunningOverview {
  runs: RunRow[];
  weeks: { start: string; km: number }[];
  thisWeekKm: number;
  totalKm: number;
  bests: Partial<Record<EffortKey, { timeS: number; activityId: string; date: string }>>;
  predictions: Partial<Record<RaceKey, { timeS: number; fromDate: string; fromM: number }>>;
  plan: PlanView | null;
}

/** Alles für die Lauf-Übersicht (Kunde und Coach): Läufe, Wochenkilometer, Bestzeiten, Prognosen, Plan. */
export async function loadRunningOverview(supabase: DB, clientId: string, today: string): Promise<RunningOverview> {
  const [{ data }, plan] = await Promise.all([
    supabase.from("activities").select(RUN_COLUMNS).eq("client_id", clientId).eq("status", "completed")
      .in("activity_type", [...RUN_TYPES]).not("performed_on", "is", null)
      .order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
    loadRunningPlan(supabase, clientId),
  ]);
  const runs = (data ?? []).map(toRun);

  const thisMonday = mondayOf(today);
  const weeks = Array.from({ length: 12 }, (_, i) => ({ start: addDays(thisMonday, -7 * (11 - i)), km: 0 }));
  let totalKm = 0;
  for (const r of runs) {
    totalKm += r.distanceM / 1000;
    const w = weeks.find((x) => r.performed_on >= x.start && r.performed_on < addDays(x.start, 7));
    if (w) w.km += r.distanceM / 1000;
  }
  for (const w of weeks) w.km = Math.round(w.km * 10) / 10;

  const bests: RunningOverview["bests"] = {};
  for (const r of runs) {
    for (const k of EFFORT_KEYS) {
      const v = r.best_efforts[k];
      if (v && (!bests[k] || v < bests[k]!.timeS)) bests[k] = { timeS: v, activityId: r.id, date: r.performed_on };
    }
  }

  // Prognose aus den letzten 16 Wochen: ganze Läufe plus schnellste Abschnitte aus GPX-Spuren
  const since = addDays(today, -112);
  const efforts: Effort[] = [];
  for (const r of runs) {
    if (r.performed_on < since) continue;
    if (r.distanceM > 0 && r.durationS > 0) efforts.push({ distanceM: r.distanceM, timeS: r.durationS, date: r.performed_on });
    for (const k of EFFORT_KEYS) {
      const v = r.best_efforts[k];
      if (v) efforts.push({ distanceM: EFFORT_DISTANCES[k], timeS: v, date: r.performed_on });
    }
  }
  const predictions: RunningOverview["predictions"] = {};
  for (const k of RACE_KEYS) {
    const p = predictRace(efforts, RACE_DISTANCES[k]);
    if (p) predictions[k] = { timeS: Math.round(p.timeS), fromDate: p.from.date, fromM: p.from.distanceM };
  }

  return {
    runs, weeks, thisWeekKm: weeks[11].km, totalKm: Math.round(totalKm * 10) / 10, bests, predictions,
    plan: plan ? buildPlanView(plan, runs, today, predictions[plan.race]?.timeS ?? null) : null,
  };
}

export interface RunTrack { track: [number, number][]; profile: [number, number][]; splits: { d: number; s: number; e: number | null }[]; privacy_trim_m: number }

export async function loadRun(supabase: DB, clientId: string, id: string) {
  const [{ data }, { data: track }] = await Promise.all([
    supabase.from("activities").select(RUN_COLUMNS).eq("id", id).eq("client_id", clientId).eq("status", "completed").maybeSingle(),
    supabase.from("activity_tracks").select("track, profile, splits, privacy_trim_m").eq("activity_id", id).eq("client_id", clientId).maybeSingle(),
  ]);
  if (!data) return null;
  return { run: toRun(data), track: (track as RunTrack | null) ?? null };
}
