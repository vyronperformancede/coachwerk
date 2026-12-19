import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/server/ai";
import { dayForWeekday, loadNutritionStructure } from "@/server/nutrition";
import { weekdayIndex } from "@/server/training";
import { GOAL_COLS, resolveGoals, trainedOn } from "@/server/nutrition-goals";
import { hasRestGoals } from "@/lib/nutrition/day-goals";
import type { Remaining } from "@/lib/ai/menu-prompt";

/**
 * Status „Speisekarten-Scanner“ für die angemeldete Person.
 * - off: Anbieter, globaler Schalter oder Tarif fehlen (Funktion unsichtbar)
 * - trial: im Testzeitraum gesperrt (Funktion unsichtbar)
 * - no_consent: Einwilligung fehlt (wird im Scanner angeboten)
 * - limit: Monatslimit erreicht
 * - ready: Scannen möglich
 */
export type MenuScanState = "off" | "trial" | "no_consent" | "limit" | "ready";
export interface MenuScanStatus { state: MenuScanState; used: number; limit: number }

export async function menuScanStatus(organizationId: string): Promise<MenuScanStatus> {
  if (!aiStatus().available) return { state: "off", used: 0, limit: 0 };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_menu_scan_status", { p_org: organizationId });
  if (error || !data) return { state: "off", used: 0, limit: 0 };
  const s = data as { available: boolean; reason: string | null; consent: boolean; used: number; limit: number };
  const base = { used: Number(s.used) || 0, limit: Number(s.limit) || 0 };
  if (!s.available) return { state: s.reason === "trial" ? "trial" : "off", ...base };
  if (!s.consent) return { state: "no_consent", ...base };
  if (base.used >= base.limit) return { state: "limit", ...base };
  return { state: "ready", ...base };
}

/** Tagesziele (Plan vor eigenen Zielen, wie im Tagebuch) und bisher gegessene Werte eines Tages. */
export async function loadDayGoalsAndEaten(clientId: string, date: string): Promise<{ goals: Remaining; eaten: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }; waterTarget?: number | null }> {
  const supabase = await createClient();
  const [{ data: settings }, { data: assignment }, { data: logs }] = await Promise.all([
    supabase.from("client_nutrition_settings").select(GOAL_COLS).eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id").eq("client_id", clientId).in("status", ["active", "scheduled"])
      .lte("start_date", date).or(`end_date.is.null,end_date.gte.${date}`).order("start_date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("nutrition_logs").select("kcal, protein_g, carbs_g, fat_g").eq("client_id", clientId).eq("log_date", date).limit(500),
  ]);
  let planDay = null;
  if (assignment) {
    const { data: versionId } = await supabase.rpc("nutrition_version_on", { p_plan: assignment.plan_id, p_date: date });
    if (versionId) planDay = dayForWeekday(await loadNutritionStructure(versionId), weekdayIndex(date)) ?? null;
  }
  const sum = (k: "kcal" | "protein_g" | "carbs_g" | "fat_g") => (logs ?? []).reduce((s, l) => s + Number(l[k] ?? 0), 0);
  const eaten = { kcal: sum("kcal"), protein_g: sum("protein_g"), carbs_g: sum("carbs_g"), fat_g: sum("fat_g") };
  if (planDay && (planDay.kcal_target || planDay.protein_target_g)) {
    return { goals: { kcal: planDay.kcal_target, protein_g: planDay.protein_target_g, carbs_g: planDay.carbs_target_g, fat_g: planDay.fat_target_g }, eaten, waterTarget: planDay.water_target_ml ?? null };
  }
  const own = resolveGoals(settings, date, hasRestGoals(settings) ? await trainedOn(clientId, date) : false);
  return { goals: { kcal: own.kcal, protein_g: own.protein_g, carbs_g: own.carbs_g, fat_g: own.fat_g }, eaten, waterTarget: planDay?.water_target_ml ?? null };
}
