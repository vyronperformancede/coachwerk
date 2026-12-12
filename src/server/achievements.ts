import "server-only";
import { createClient } from "@/lib/supabase/server";
import { buildAchievementView, type MetricView } from "@/lib/achievements";

export interface AchievementData {
  view: MetricView[];
  total: number;
  unlocked: number;
}

/**
 * Erfolge eines Kunden laden. Mit `sync` werden zuvor neu erreichte Abzeichen in der
 * Datenbank freigeschaltet (Berechnung dort, nie aus Werten des Browsers).
 * Zugriff: Kunde selbst oder Team mit Zugriff auf den Kunden (RLS + Prüfung in den Funktionen).
 */
export async function loadAchievements(clientId: string, opts: { sync?: boolean } = {}): Promise<AchievementData | null> {
  const supabase = await createClient();
  if (opts.sync) {
    const { error } = await supabase.rpc("sync_achievements", { p_client: clientId });
    if (error) return null;
  }
  const [{ data: defs }, { data: unlocked }, { data: progress }] = await Promise.all([
    supabase.from("achievement_definitions").select("key, metric, threshold, tier, sort_order").order("sort_order"),
    supabase.from("client_achievements").select("achievement_key, unlocked_at, seen_at").eq("client_id", clientId),
    supabase.rpc("achievement_progress", { p_client: clientId }),
  ]);
  if (!defs) return null;
  const values = Object.fromEntries((progress ?? []).map((p) => [p.metric, Number(p.value)]));
  const view = buildAchievementView(defs.map((d) => ({ ...d, threshold: Number(d.threshold) })), unlocked ?? [], values);
  return { view, total: defs.length, unlocked: (unlocked ?? []).length };
}

/** Neue Abzeichen als gesehen markieren (nur der Kunde selbst). */
export async function markAchievementsSeen(clientId: string) {
  const supabase = await createClient();
  await supabase.rpc("mark_achievements_seen", { p_client: clientId });
}

/**
 * Für die Startseite: neu erreichte Abzeichen freischalten und die noch nicht gesehenen liefern.
 * Fehler werden verschluckt (die Startseite soll nie an Abzeichen scheitern).
 */
export async function loadUnseenAchievements(clientId: string): Promise<{ metric: string; threshold: number; tier: number }[]> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("sync_achievements", { p_client: clientId });
  if (error) return [];
  const { data } = await supabase.from("client_achievements").select("achievement_key, achievement_definitions(metric, threshold, tier)")
    .eq("client_id", clientId).is("seen_at", null).order("unlocked_at", { ascending: false }).limit(50);
  return (data ?? []).flatMap((r) => r.achievement_definitions ? [{ metric: r.achievement_definitions.metric, threshold: Number(r.achievement_definitions.threshold), tier: r.achievement_definitions.tier }] : [])
    .sort((a, b) => b.tier - a.tier);
}
