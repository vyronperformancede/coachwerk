import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadOrgFeatures } from "@/server/billing";
import { loadEnabledFlags } from "@/server/flags";
import { CLIENT_DISCOVERIES, COACH_DISCOVERIES, DISCOVERY_FLAG_OFF, pickDiscoveries, type DiscoveryItem } from "@/lib/discovery";

type Count = PromiseLike<{ count: number | null }>;

/** Ist der Funktions-Entdecker global aus? (Schalter module.discovery angelegt und ausgeschaltet) */
async function switchedOff(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("feature_flags").select("enabled").eq("key", DISCOVERY_FLAG_OFF).maybeSingle();
  return data?.enabled === false;
}

const dayNumber = () => Math.floor(Date.now() / 86_400_000);

/** Tipps für Kunden und Selbst-Tracker: welche Funktionen hat dieser Kunde noch nie benutzt? */
export async function loadClientDiscoveries(orgId: string, clientId: string, personal: boolean): Promise<DiscoveryItem[]> {
  if (await switchedOff()) return [];
  const supabase = await createClient();
  const c = (table: "daily_checks" | "progress_photos" | "meal_photos" | "client_shopping_lists" | "fasting_sessions" | "habit_logs" | "client_circuits" | "activity_tracks" | "recovery_logs"): Count =>
    supabase.from(table).select("client_id", { count: "exact", head: true }).eq("client_id", clientId);
  const checks: Record<string, Count> = {
    dailyCheck: c("daily_checks"), photos: c("progress_photos"), mealPhotos: c("meal_photos"), shopping: c("client_shopping_lists"),
    nutritionGoals: c("fasting_sessions"), habits: c("habit_logs"), circuits: c("client_circuits"), running: c("activity_tracks"), recovery: c("recovery_logs"),
  };
  const [features, flags, counts] = await Promise.all([
    loadOrgFeatures(orgId), loadEnabledFlags(),
    Promise.all(Object.entries(checks).map(async ([k, q]) => [k, (await q).count ?? 0] as const)),
  ]);
  const used = new Set(counts.filter(([, n]) => n > 0).map(([k]) => k));
  return pickDiscoveries(CLIENT_DISCOVERIES, { features, flags, personal, used, dismissed: [], day: dayNumber() });
}

/** Tipps für Coaches: Funktionen ihres Tarifs, die im Team noch niemand genutzt hat. */
export async function loadCoachDiscoveries(orgId: string, permissions: Set<string>): Promise<DiscoveryItem[]> {
  if (await switchedOff()) return [];
  const supabase = await createClient();
  const o = (table: "checkin_schedules" | "message_broadcasts" | "challenges" | "leads" | "client_social_consents" | "coach_substitutions"): Count =>
    supabase.from(table).select("organization_id", { count: "exact", head: true }).eq("organization_id", orgId);
  const checks: Record<string, Count> = {
    checkins: o("checkin_schedules"), communication: o("message_broadcasts"), challenges: o("challenges"),
    leadQuiz: o("leads"), socialPost: o("client_social_consents"), substitution: o("coach_substitutions"),
  };
  const [features, flags, counts] = await Promise.all([
    loadOrgFeatures(orgId), loadEnabledFlags(),
    Promise.all(Object.entries(checks).map(async ([k, q]) => [k, (await q).count ?? 0] as const)),
  ]);
  const used = new Set(counts.filter(([, n]) => n > 0).map(([k]) => k));
  return pickDiscoveries(COACH_DISCOVERIES, { features, flags, personal: false, permissions, used, dismissed: [], day: dayNumber() });
}
