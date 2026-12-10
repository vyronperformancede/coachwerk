import "server-only";
import { createClient } from "@/lib/supabase/server";

export const ADMIN_PAGE_SIZE = 50;

export interface PlatformStats {
  organizations: { total: number; active: number; suspended: number; new30: number };
  users: { total: number; new30: number; locked: number };
  activeCoaches: number;
  activeClients: number;
  subscriptions: { active: number; trialing: number; pastDue: number; canceled30: number; byPlan: Record<string, number>; unpriced: number };
  mrrCents: number;
  arrCents: number;
  storageBytes: number;
  errors24h: number;
  openPrivacyRequests: number;
}

export interface AdminOrg {
  id: string; name: string; slug: string; status: string; isDemo: boolean; createdAt: string;
  plan: string | null; subscriptionStatus: string | null; trialEnd: string | null;
  activeClients: number; staff: number; storageBytes: number;
  owner: { name: string | null; email: string | null } | null;
  overrides: { max_active_clients: number | null; max_staff: number | null; storage_mb: number | null; extra_features: string[]; note: string | null } | null;
}

export interface AdminUser {
  id: string; email: string | null; name: string | null; createdAt: string; lastSignInAt: string | null;
  emailConfirmed: boolean; lockedAt: string | null; isAdmin: boolean; memberships: { org: string; role: string }[];
}

export interface SystemStatus {
  dbTime: string;
  lastJobRun: { at: string } | null;
  automationQueue: { pending: number; failed24h: number };
  emailOutbox: { pending: number; failed7d: number };
  stripeEvents24h: number;
  errors24h: number;
  migrations: number;
}

/** Alle Admin-RPCs prüfen Super-Admin + aal2 in der Datenbank. */
export async function loadPlatformStats() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_platform_stats");
  if (error) throw new Error("admin_stats_failed");
  return data as unknown as PlatformStats;
}

export async function loadAdminOrgs(query: string, page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_organizations", { p_query: query, p_limit: ADMIN_PAGE_SIZE + 1, p_offset: page * ADMIN_PAGE_SIZE });
  if (error) throw new Error("admin_orgs_failed");
  const rows = (data ?? []) as unknown as AdminOrg[];
  return { rows: rows.slice(0, ADMIN_PAGE_SIZE), hasMore: rows.length > ADMIN_PAGE_SIZE };
}

export async function loadAdminUsers(query: string, page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", { p_query: query, p_limit: ADMIN_PAGE_SIZE + 1, p_offset: page * ADMIN_PAGE_SIZE });
  if (error) throw new Error("admin_users_failed");
  const rows = (data ?? []) as unknown as AdminUser[];
  return { rows: rows.slice(0, ADMIN_PAGE_SIZE), hasMore: rows.length > ADMIN_PAGE_SIZE };
}

export async function loadSystemStatus() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_system_status");
  if (error) throw new Error("admin_status_failed");
  return data as unknown as SystemStatus;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
