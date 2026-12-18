import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CoachHealthRow } from "@/lib/admin-ops/coach-health";
import type { FeaturePathData } from "@/lib/admin-ops/feature-paths";
import type { TaxRow } from "@/lib/admin-ops/tax-export";
import type { PublicIncident } from "@/lib/admin-ops/system-watch";

export interface IncidentRow { id: string; check_key: string; severity: string; is_public: boolean; started_at: string; last_seen_at: string; resolved_at: string | null; detail: Record<string, number> }

/** Störungen der letzten 30 Tage und alle offenen (nur Super-Admin per RLS). */
export async function loadIncidents(): Promise<IncidentRow[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data } = await supabase.from("system_incidents")
    .select("id, check_key, severity, is_public, started_at, last_seen_at, resolved_at, detail")
    .or(`resolved_at.is.null,started_at.gte.${since}`)
    .order("started_at", { ascending: false }).limit(100);
  return (data ?? []) as unknown as IncidentRow[];
}

/** Öffentlicher Verlauf für /status (ohne Anmeldung). */
export async function loadPublicHistory(): Promise<PublicIncident[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_status_history", { p_days: 90 });
  if (error) return [];
  return (data ?? []) as unknown as PublicIncident[];
}

export async function loadTaxRows(period: string): Promise<TaxRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_tax_export", { p_period: period });
  if (error) throw new Error("tax_export_failed");
  return (data ?? []) as unknown as TaxRow[];
}

export async function loadCoachHealth(): Promise<CoachHealthRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_coach_health");
  if (error) throw new Error("coach_health_failed");
  return (data ?? []) as unknown as CoachHealthRow[];
}

export async function loadFeaturePaths(days: number, kind: "coach" | "personal" | null): Promise<FeaturePathData> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_feature_paths", { p_days: days, p_kind: kind ?? undefined });
  if (error) throw new Error("feature_paths_failed");
  return data as unknown as FeaturePathData;
}
