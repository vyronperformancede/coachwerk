import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addDays, type HabitDef, type LogMap } from "@/lib/habits";

type DB = SupabaseClient<Database>;

export interface HabitRow extends HabitDef { id: string; title: string; description: string | null; unit: string | null; streaks_enabled: boolean; paused_at: string | null }

export async function loadHabits(supabase: DB, clientId: string, today: string, opts: { includePaused: boolean }) {
  let q = supabase.from("habits")
    .select("id, title, description, kind, target_value, unit, frequency, weekdays, times_per_week, start_date, end_date, streaks_enabled, paused_at")
    .eq("client_id", clientId).is("archived_at", null).order("created_at");
  if (!opts.includePaused) q = q.is("paused_at", null);
  const { data: habits } = await q;
  const ids = (habits ?? []).map((h) => h.id);
  const since = addDays(today, -400);
  const [{ data: logs }, { data: comments }] = ids.length
    ? await Promise.all([
        supabase.from("habit_logs").select("habit_id, log_date, value").in("habit_id", ids).gte("log_date", since),
        supabase.from("habit_comments").select("id, habit_id, body, created_at").in("habit_id", ids).order("created_at", { ascending: false }).limit(50),
      ])
    : [{ data: [] }, { data: [] }];
  const logMaps = new Map<string, LogMap>();
  for (const l of logs ?? []) {
    const m = logMaps.get(l.habit_id) ?? new Map();
    m.set(l.log_date, Number(l.value));
    logMaps.set(l.habit_id, m);
  }
  const rows: HabitRow[] = (habits ?? []).map((h) => ({
    ...h, kind: h.kind as HabitDef["kind"], frequency: h.frequency as HabitDef["frequency"],
    target_value: h.target_value === null ? null : Number(h.target_value), weekdays: h.weekdays ?? [],
  }));
  return { habits: rows, logMaps, comments: comments ?? [] };
}

export async function loadActivities(supabase: DB, clientId: string, limit = 30) {
  const [{ data: planned }, { data: done }] = await Promise.all([
    supabase.from("activities").select("id, activity_type, custom_type, planned_date, target_duration_min, target_distance_km, coach_note")
      .eq("client_id", clientId).eq("status", "planned").order("planned_date").limit(30),
    supabase.from("activities").select("id, activity_type, custom_type, status, performed_on, planned_date, duration_min, distance_km, avg_heart_rate, rpe, steps, notes, planned_by")
      .eq("client_id", clientId).neq("status", "planned").order("performed_on", { ascending: false, nullsFirst: false }).limit(limit),
  ]);
  return { planned: planned ?? [], history: done ?? [] };
}
