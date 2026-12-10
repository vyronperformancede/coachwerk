import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";

export type CheckState = "ok" | "degraded" | "down";
export interface HealthReport {
  status: CheckState;
  checkedAt: string;
  checks: { app: CheckState; database: CheckState; auth: CheckState };
  maintenance: boolean;
}

const TIMEOUT_MS = 3000;

function withTimeout<T>(p: PromiseLike<T>): Promise<T> {
  return Promise.race([
    Promise.resolve(p),
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS)),
  ]);
}

/**
 * Prüft App, Datenbank (öffentliche RPC `system_notice`) und Supabase-Auth.
 * Gibt keine internen Details (Hosts, Fehlermeldungen, Versionen) preis.
 */
export async function checkHealth(): Promise<HealthReport> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let database: CheckState = "down";
  let auth: CheckState = "down";
  let maintenance = false;

  if (url && key) {
    const supabase = createSupabase(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const started = Date.now();
    try {
      const { data, error } = await withTimeout(supabase.rpc("system_notice"));
      if (!error) {
        database = Date.now() - started > 1500 ? "degraded" : "ok";
        maintenance = (data as { maintenance?: { enabled?: boolean } } | null)?.maintenance?.enabled === true;
      }
    } catch { /* bleibt "down" */ }
    try {
      const res = await withTimeout(fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store" }));
      auth = res.ok ? "ok" : "down";
    } catch { /* bleibt "down" */ }
  }

  const checks = { app: "ok" as CheckState, database, auth };
  const values = Object.values(checks);
  const status: CheckState = values.every((v) => v === "ok") ? "ok" : values.includes("down") ? "down" : "degraded";
  return { status, checkedAt: new Date().toISOString(), checks, maintenance };
}
