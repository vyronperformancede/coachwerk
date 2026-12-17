import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { aggregate, BUILTIN_METRICS, toDisplay, unitLabel, type MetricDef, type Point, type UnitSystem } from "@/lib/progress/series";
import { addDays, forecastGoal, isForecastMetric, type Forecast } from "@/lib/progress/forecast";
import { isoDateInTz } from "@/lib/training-schedule";

type DB = SupabaseClient<Database>;

export interface Entry { id: string; date: string; value: number; source: string; source_note: string | null; created_by: string | null }
export interface PhotoItem { id: string; file_id: string; view: string; label: string | null; date: string; fromCheckin: boolean; consent: string | null }

/** Kennzahlen-Katalog inkl. eigener Messwerte der Organisation. */
export async function loadMetricDefs(supabase: DB, orgId: string): Promise<MetricDef[]> {
  const { data } = await supabase.from("progress_metric_definitions").select("key, label, unit").eq("organization_id", orgId).is("archived_at", null).order("label");
  return [
    ...BUILTIN_METRICS,
    ...(data ?? []).map((d) => ({ key: d.key, label: d.label, unit: "none" as const, customUnit: d.unit, manual: true, agg: "avg" as const, decimals: 2 })),
  ];
}

/** Zeitreihe einer Kennzahl. Wasser/Training werden aus den Protokollen abgeleitet. */
export async function loadSeries(supabase: DB, clientId: string, metric: string, from: string | null): Promise<{ points: Point[]; entries: Entry[] }> {
  if (metric === "water") {
    let q = supabase.from("water_logs").select("log_date, ml").eq("client_id", clientId);
    if (from) q = q.gte("log_date", from);
    const { data } = await q.order("log_date");
    return { points: (data ?? []).map((w) => ({ date: w.log_date, value: Number(w.ml) })), entries: [] };
  }
  if (metric === "training_sessions") {
    let q = supabase.from("workout_sessions").select("started_at").eq("client_id", clientId).eq("status", "completed");
    if (from) q = q.gte("started_at", `${from}T00:00:00Z`);
    const { data } = await q.order("started_at");
    return { points: (data ?? []).map((s) => ({ date: isoDateInTz(new Date(s.started_at)), value: 1 })), entries: [] };
  }
  let q = supabase.from("body_measurements").select("id, measured_on, value, source, source_note, created_by").eq("client_id", clientId).eq("metric_key", metric);
  if (from) q = q.gte("measured_on", from);
  const { data } = await q.order("measured_on").order("created_at");
  const entries = (data ?? []).map((m) => ({ id: m.id, date: m.measured_on, value: Number(m.value), source: m.source, source_note: m.source_note, created_by: m.created_by }));
  return { points: entries.map((e) => ({ date: e.date, value: e.value })), entries };
}

export async function loadGoals(supabase: DB, clientId: string) {
  const { data } = await supabase.from("goals").select("id, metric_key, start_value, target_value, start_date, target_date, note, status")
    .eq("client_id", clientId).order("status").order("start_date", { ascending: false });
  return (data ?? []).map((g) => ({ ...g, start_value: g.start_value === null ? null : Number(g.start_value), target_value: Number(g.target_value) }));
}

const CHECKIN_VIEWS: Record<string, string> = { photo_front: "front", photo_side: "side", photo_back: "back" };

/** Fortschrittsbilder + Bilder aus Check-in-Fragen (vorne/seitlich/hinten). */
export async function loadPhotos(supabase: DB, clientId: string): Promise<PhotoItem[]> {
  const [{ data: photos }, { data: att }] = await Promise.all([
    supabase.from("progress_photos").select("id, file_id, view, custom_label, taken_on, publication_consent_at").eq("client_id", clientId).order("taken_on", { ascending: false }).limit(200),
    supabase.from("checkin_attachments").select("file_id, question_key, checkins(due_date, submitted_at)").eq("client_id", clientId)
      .in("question_key", Object.keys(CHECKIN_VIEWS)).limit(300),
  ]);
  const own: PhotoItem[] = (photos ?? []).map((p) => ({ id: p.id, file_id: p.file_id, view: p.view, label: p.custom_label, date: p.taken_on, fromCheckin: false, consent: p.publication_consent_at }));
  const fromCheckins: PhotoItem[] = (att ?? []).flatMap((a) => {
    const c = a.checkins as { due_date: string; submitted_at: string | null } | null;
    if (!c?.submitted_at) return [];
    return [{ id: `c-${a.file_id}`, file_id: a.file_id, view: CHECKIN_VIEWS[a.question_key], label: null, date: isoDateInTz(new Date(c.submitted_at)), fromCheckin: true, consent: null }];
  });
  return [...own, ...fromCheckins].sort((a, b) => b.date.localeCompare(a.date));
}

export interface GoalForecast {
  goal: Awaited<ReturnType<typeof loadGoals>>[number];
  def: MetricDef;
  /** Anzeigeeinheit */
  unit: string;
  forecast: Forecast;
  /** Zielwerte in Anzeigeeinheit */
  targetDisplay: number;
}

/**
 * Prognosen für alle aktiven Ziele mit prognosefähiger Kennzahl (Werte in Anzeigeeinheit).
 * Ausgewertet werden die letzten 90 Tage, unabhängig vom gewählten Zeitraum der Kurve.
 */
export async function loadGoalForecasts(supabase: DB, opts: { clientId: string; orgId: string; today: string; sys: UnitSystem; defs?: MetricDef[]; goals?: Awaited<ReturnType<typeof loadGoals>> }): Promise<GoalForecast[]> {
  const [defs, goals] = await Promise.all([opts.defs ?? loadMetricDefs(supabase, opts.orgId), opts.goals ?? loadGoals(supabase, opts.clientId)]);
  const active = goals.filter((g) => g.status === "active" && isForecastMetric(g.metric_key));
  const from = addDays(opts.today, -89);
  return Promise.all(active.flatMap((g) => {
    const def = defs.find((d) => d.key === g.metric_key);
    if (!def) return [];
    return [(async () => {
      const { points } = await loadSeries(supabase, opts.clientId, g.metric_key, from);
      const conv = (v: number) => toDisplay(v, def.unit, opts.sys);
      const daily = aggregate(points.map((p) => ({ date: p.date, value: conv(p.value) })), "day", def.agg);
      const targetDisplay = conv(g.target_value);
      const forecast = forecastGoal({ start_value: g.start_value === null ? null : conv(g.start_value), target_value: targetDisplay, start_date: g.start_date, target_date: g.target_date }, daily, opts.today);
      return { goal: g, def, unit: unitLabel(def.unit, opts.sys, def.customUnit), forecast, targetDisplay };
    })()];
  }));
}
