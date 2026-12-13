import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoDateInTz, weekdayIndex } from "@/lib/training-schedule";
import { goalsForDay, supplementDue, type GoalSettings, type ResolvedGoals, type SupplementTiming } from "@/lib/nutrition/day-goals";

export const GOAL_COLS = "kcal_goal, protein_goal_g, carbs_goal_g, fat_goal_g, rest_kcal_goal, rest_protein_goal_g, rest_carbs_goal_g, rest_fat_goal_g, training_weekdays, adaptive_enabled, weekly_rate_kg, goals_set_by_staff";
export const SUGGESTION_COLS = "id, week_start, status, reason, logged_days, weigh_ins, avg_intake_kcal, weight_trend_kg_week, estimated_tdee_kcal, weekly_rate_kg, current_kcal, suggested_kcal, applied_kcal, decided_at, created_at";

export interface Suggestion {
  id: string; week_start: string; status: "pending" | "accepted" | "dismissed" | "no_change" | "insufficient"; reason: "few_logs" | "few_weights" | "no_goal" | null;
  logged_days: number; weigh_ins: number; avg_intake_kcal: number | null; weight_trend_kg_week: number | null; estimated_tdee_kcal: number | null;
  weekly_rate_kg: number; current_kcal: number | null; suggested_kcal: number | null; applied_kcal: number | null; decided_at: string | null; created_at: string;
}
export interface SupplementItem { id: string; name: string; dose: string | null; timing: SupplementTiming; weekdays: number[]; notes: string | null; active: boolean; by_staff: boolean; created_at: string }
export interface FastingSession { id: string; started_at: string; ended_at: string | null; target_hours: number }

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Wurde an diesem Tag (Zeitzone Berlin wie das Tagebuch) ein Training protokolliert? */
export async function trainedOn(clientId: string, date: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("workout_sessions").select("started_at").eq("client_id", clientId).neq("status", "abandoned")
    .gte("started_at", `${shift(date, -1)}T00:00:00Z`).lte("started_at", `${shift(date, 1)}T23:59:59Z`).limit(20);
  return (data ?? []).some((s) => isoDateInTz(new Date(s.started_at)) === date);
}

/** Eigene Tagesziele mit Trainings-/Ruhetag-Unterscheidung. */
export function resolveGoals(settings: Partial<GoalSettings> | null, date: string, trained: boolean): ResolvedGoals {
  if (!settings) return goalsForDay(null, 0, false);
  return goalsForDay({
    kcal_goal: settings.kcal_goal ?? null, protein_goal_g: settings.protein_goal_g ?? null, carbs_goal_g: settings.carbs_goal_g ?? null, fat_goal_g: settings.fat_goal_g ?? null,
    rest_kcal_goal: settings.rest_kcal_goal ?? null, rest_protein_goal_g: settings.rest_protein_goal_g ?? null,
    rest_carbs_goal_g: settings.rest_carbs_goal_g ?? null, rest_fat_goal_g: settings.rest_fat_goal_g ?? null,
    training_weekdays: settings.training_weekdays ?? [],
  }, weekdayIndex(date), trained);
}

export async function loadSuggestions(clientId: string, limit = 8): Promise<Suggestion[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("nutrition_target_suggestions").select(SUGGESTION_COLS).eq("client_id", clientId).order("week_start", { ascending: false }).limit(limit);
  return (data ?? []).map((s) => ({ ...s, weight_trend_kg_week: s.weight_trend_kg_week === null ? null : Number(s.weight_trend_kg_week), weekly_rate_kg: Number(s.weekly_rate_kg) })) as Suggestion[];
}

export async function loadFasts(clientId: string, limit = 20): Promise<FastingSession[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("fasting_sessions").select("id, started_at, ended_at, target_hours").eq("client_id", clientId).order("started_at", { ascending: false }).limit(limit);
  return (data ?? []).map((f) => ({ ...f, target_hours: Number(f.target_hours) }));
}

export async function loadSupplements(clientId: string, opts: { activeOnly?: boolean } = {}): Promise<SupplementItem[]> {
  const supabase = await createClient();
  let q = supabase.from("supplement_items").select("id, name, dose, timing, weekdays, notes, active, by_staff, created_at").eq("client_id", clientId);
  if (opts.activeOnly) q = q.eq("active", true);
  const { data } = await q.order("sort_order").order("created_at").limit(100);
  return (data ?? []) as SupplementItem[];
}

/** Heute fällige Supplements und bereits genommene. */
export async function loadSupplementDay(clientId: string, date: string) {
  const supabase = await createClient();
  const [items, { data: intakes }] = await Promise.all([
    loadSupplements(clientId, { activeOnly: true }),
    supabase.from("supplement_intakes").select("item_id").eq("client_id", clientId).eq("intake_date", date),
  ]);
  const wd = weekdayIndex(date);
  return { due: items.filter((i) => supplementDue(i.weekdays, wd)), taken: (intakes ?? []).map((i) => i.item_id), hasAny: items.length > 0 };
}
