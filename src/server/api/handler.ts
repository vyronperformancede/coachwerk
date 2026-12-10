import "server-only";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { API_KEY_PATTERN, hashApiKey, type ApiMode, type ApiScope } from "@/lib/api/keys";

/**
 * Gemeinsamer Rahmen für die öffentliche REST-API v1:
 * Bearer-Schlüssel prüfen (nur Hash), Rate-Limit je Minute, Bereich (Scope) prüfen, Antwort protokollieren.
 * Danach arbeitet der Handler mit dem Service-Client – jede Abfrage MUSS auf ctx.orgId (und im Testmodus auf
 * Demo-Daten) eingeschränkt werden. Gesundheitsdaten werden über die API nie ausgeliefert.
 */
export interface ApiContext {
  orgId: string;
  keyId: string;
  mode: ApiMode;
  scopes: string[];
  db: ReturnType<typeof createServiceClient>;
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export function apiError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

/** Normalisierter Pfad fürs Protokoll: IDs ersetzt, keine Query-Strings. */
function logPath(url: URL) {
  return url.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id").slice(0, 200);
}

export async function withApi(req: Request, scope: ApiScope | null, handler: (ctx: ApiContext) => Promise<Response>): Promise<Response> {
  const started = Date.now();
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!API_KEY_PATTERN.test(key)) return apiError(401, "unauthorized", "Missing or invalid API key.", { "WWW-Authenticate": "Bearer" });
  const db = createServiceClient();
  const { data, error } = await db.rpc("api_authenticate", { p_hash: hashApiKey(key) });
  const k = data?.[0];
  if (error || !k) return apiError(503, "unavailable", "Service temporarily unavailable.");
  if (!k.allowed && k.reason === "invalid") return apiError(401, "unauthorized", "Missing or invalid API key.", { "WWW-Authenticate": "Bearer" });
  const rateHeaders = {
    "X-RateLimit-Limit": String(k.rate_limit),
    "X-RateLimit-Remaining": String(Math.max(0, k.rate_limit - k.hits)),
    "X-API-Version": "1",
  };
  let res: Response;
  if (!k.allowed && k.reason === "plan") res = apiError(403, "plan", "API access is not included in the current plan.", rateHeaders);
  else if (!k.allowed && k.reason === "daily_limit") {
    const now = new Date();
    const retry = Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime()) / 1000);
    res = apiError(429, "daily_limit", "The daily API request quota of this plan is used up.", { ...rateHeaders, "Retry-After": String(retry) });
  } else if (!k.allowed) res = apiError(429, "rate_limited", "Too many requests.", { ...rateHeaders, "Retry-After": String(60 - new Date().getUTCSeconds()) });
  else if (scope && !k.scopes.includes(scope)) res = apiError(403, "insufficient_scope", `This key lacks the scope ${scope}.`, rateHeaders);
  else {
    try {
      res = await handler({ orgId: k.organization_id!, keyId: k.key_id!, mode: k.mode as ApiMode, scopes: k.scopes, db });
    } catch {
      res = apiError(500, "internal", "Internal error.");
    }
    for (const [h, v] of Object.entries(rateHeaders)) res.headers.set(h, v);
  }
  res.headers.set("Cache-Control", "no-store");
  const method = req.method.toUpperCase() as Method;
  if (k.organization_id && ["GET", "POST", "PATCH", "DELETE"].includes(method)) {
    await db.from("api_request_logs").insert({
      organization_id: k.organization_id, key_id: k.key_id, method, path: logPath(new URL(req.url)), status: res.status, duration_ms: Date.now() - started,
    });
  }
  return res;
}

/** Paginierung: ?limit=1..100 (Standard 25) & ?offset=0..10000 */
export function pageParams(url: URL) {
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "25", 10) || 25));
  const offset = Math.min(10_000, Math.max(0, Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0));
  return { limit, offset };
}

export function list<T>(data: T[], limit: number, offset: number) {
  const hasMore = data.length > limit;
  return NextResponse.json({ data: data.slice(0, limit), has_more: hasMore, next_offset: hasMore ? offset + limit : null });
}

/** JSON-Body lesen (max. 64 KB); null bei ungültigem oder zu großem Inhalt. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? "0") > 64_000) return null;
  const text = await req.text();
  if (text.length > 64_000) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CLIENT_COLUMNS = "id, client_number, first_name, last_name, email, phone, status, tags, coaching_start, coaching_end, created_at, updated_at";
