import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface DeviceRow { sessionId: string; browser: string; os: string; kind: string; firstSeen: string; lastSeen: string; current: boolean }

/** Eigene angemeldete Geräte (aktuelles zuerst). */
export async function loadMyDevices(): Promise<DeviceRow[]> {
  const { data } = await (await createClient()).rpc("my_devices");
  const rows = (data ?? []).map((d) => ({
    sessionId: d.session_id, browser: d.browser, os: d.os, kind: d.kind, firstSeen: d.first_seen, lastSeen: d.last_seen, current: d.current,
  }));
  return rows.sort((a, b) => Number(b.current) - Number(a.current));
}

export interface FamilyShareRow {
  id: string; label: string; displayName: string; stats: ("workouts" | "streak" | "weight" | "activities")[];
  expiresAt: string | null; revokedAt: string | null; lastViewedAt: string | null; viewCount: number; createdAt: string;
  state: "active" | "expired" | "revoked";
}

export async function loadFamilyShares(clientId: string): Promise<FamilyShareRow[]> {
  const { data } = await (await createClient()).from("progress_share_links")
    .select("id, label, display_name, show_weight, show_workouts, show_streak, show_activities, expires_at, revoked_at, last_viewed_at, view_count, created_at")
    .eq("client_id", clientId).order("created_at", { ascending: false }).limit(50);
  const now = Date.now();
  return (data ?? []).map((r) => ({
    id: r.id, label: r.label, displayName: r.display_name,
    stats: ([["workouts", r.show_workouts], ["streak", r.show_streak], ["weight", r.show_weight], ["activities", r.show_activities]] as const)
      .filter(([, on]) => on).map(([k]) => k),
    expiresAt: r.expires_at, revokedAt: r.revoked_at, lastViewedAt: r.last_viewed_at, viewCount: r.view_count, createdAt: r.created_at,
    state: r.revoked_at ? "revoked" : r.expires_at && Date.parse(r.expires_at) <= now ? "expired" : "active",
  }));
}

export interface PublicProgress {
  state: "ok" | "expired";
  name?: string | null; expiresAt?: string | null; unit?: "metric" | "imperial"; from?: string;
  weeks?: { week: string; count: number }[] | null; workouts?: number | null; lastWorkout?: string | null;
  streak?: number | null; weightChange?: number | null; activities?: number | null;
}

/** Öffentliche Ansicht über den Familien-Link (anonyme RPC prüft Link, Ablauf und Widerruf). */
export async function loadPublicProgress(token: string): Promise<PublicProgress | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const { data, error } = await (await createClient()).rpc("public_progress_share", { p_token: token });
  if (error || !data) return null;
  return data as unknown as PublicProgress;
}
