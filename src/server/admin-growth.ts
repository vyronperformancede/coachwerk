import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AbRow } from "@/lib/admin-growth/ab-test";

export interface BannerRow { id: string; message: string; tone: "info" | "warning" | "success"; audiences: string[]; plans: string[]; starts_at: string; ends_at: string | null; created_at: string }
export interface MyBanner { id: string; message: string; tone: "info" | "warning" | "success" }
export interface WishRow { id: string; user_id: string | null; audience: "coach" | "user"; title: string; body: string | null; status: "new" | "open" | "planned" | "done" | "declined"; admin_note: string | null; votes: number; created_at: string }
export interface WinbackRow { id: string; name: string; kind: string; plan: string | null; canceledAt: string; ownerName: string | null; ownerEmail: string | null; reason: string | null; lastWinbackAt: string | null; wasPaying: boolean }
export interface AffiliateOverview {
  codes: { code: string; active: boolean; commissionPct: number | null; percentOff: number | null; amountOffCents: number | null; redemptions: number; paying: number }[];
  months: { month: string; revenueCents: number; commissionCents: number }[];
  payouts: { month: string; amountCents: number; paidAt: string }[];
}
export interface PartnerAdminRow { userId: string; name: string | null; email: string | null; codes: string | null; earnedCents: number; paidCents: number; openCents: number; months: { month: string; commissionCents: number; paid: boolean }[] | null }
export interface AbExperiment { key: string; name: string; variant_b: Record<string, { title?: string; subtitle?: string }>; active: boolean; started_at: string | null; ended_at: string | null; created_at: string }

export async function loadBanners(): Promise<BannerRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("system_banners").select("id, message, tone, audiences, plans, starts_at, ends_at, created_at").order("created_at", { ascending: false }).limit(50);
  return (data ?? []) as BannerRow[];
}

/** Banner für die angemeldete Person im aktiven Bereich (Zielgruppe und Tarif ermittelt die Datenbank). */
export async function loadMyBanners(orgId: string): Promise<MyBanner[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_banners", { p_org: orgId });
  if (error) return [];
  return (data ?? []) as unknown as MyBanner[];
}

export async function loadCoachPlans() {
  const supabase = await createClient();
  const { data } = await supabase.from("subscription_plans").select("key, name, audience, sort").eq("is_public", true).is("archived_at", null).order("sort");
  return data ?? [];
}

/** Sichtbare Wünsche einer Zielgruppe plus eigene, dazu die eigenen Stimmen. */
export async function loadWishes(audience: "coach" | "user", userId: string) {
  const supabase = await createClient();
  const [{ data: wishes }, { data: votes }] = await Promise.all([
    supabase.from("feature_wishes").select("id, user_id, audience, title, body, status, admin_note, votes, created_at")
      .or(`status.in.(open,planned,done),user_id.eq.${userId}`).eq("audience", audience)
      .order("votes", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("feature_wish_votes").select("wish_id").eq("user_id", userId),
  ]);
  return { wishes: (wishes ?? []) as WishRow[], voted: new Set((votes ?? []).map((v) => v.wish_id)) };
}

export async function loadAllWishes(onlyNew: boolean): Promise<WishRow[]> {
  const supabase = await createClient();
  let q = supabase.from("feature_wishes").select("id, user_id, audience, title, body, status, admin_note, votes, created_at");
  if (onlyNew) q = q.eq("status", "new");
  const { data } = await q.order("created_at", { ascending: false }).limit(300);
  return (data ?? []) as WishRow[];
}

export async function loadWinbackList(): Promise<WinbackRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_winback_list", { p_days: 180 });
  if (error) throw new Error("winback_failed");
  return (data ?? []) as unknown as WinbackRow[];
}

export async function loadActivePromoCodes() {
  const supabase = await createClient();
  const { data } = await supabase.from("promo_codes").select("id, code, percent_off, amount_off_cents, currency, partner_user_id, commission_pct, active")
    .order("created_at", { ascending: false }).limit(200);
  return data ?? [];
}

export async function loadAffiliateOverview(): Promise<AffiliateOverview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("affiliate_overview");
  if (error || !data) return null;
  return data as unknown as AffiliateOverview;
}

export async function isAffiliate(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_affiliate");
  return data === true;
}

export async function loadPartnerAdmin(): Promise<PartnerAdminRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_partner_overview");
  if (error) throw new Error("partner_failed");
  return (data ?? []) as unknown as PartnerAdminRow[];
}

export async function loadAbExperiments(): Promise<{ experiments: AbExperiment[]; stats: (AbRow & { experiment_key: string })[] }> {
  const supabase = await createClient();
  const [{ data: experiments }, { data: stats }] = await Promise.all([
    supabase.from("ab_experiments").select("key, name, variant_b, active, started_at, ended_at, created_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("ab_stats").select("experiment_key, variant, views, clicks").limit(5000),
  ]);
  return { experiments: (experiments ?? []) as unknown as AbExperiment[], stats: stats ?? [] };
}

/** Aktiver Test für die Startseite (öffentlich, ohne Anmeldung). */
export async function loadActiveAb(): Promise<{ key: string; variantB: AbExperiment["variant_b"] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("active_ab_experiment");
  if (error || !data) return null;
  return data as unknown as { key: string; variantB: AbExperiment["variant_b"] };
}
