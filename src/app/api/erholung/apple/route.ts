import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { median, parseDurationMinutes, parseNumbers } from "@/lib/recovery/score";
import { hashRecoveryToken, RECOVERY_TOKEN_PATTERN } from "@/lib/recovery/token";

export const dynamic = "force-dynamic";

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const inRange = (v: number | null, min: number, max: number) => (v != null && v >= min && v <= max ? Math.round(v) : null);
const pick = (body: Record<string, unknown>, ...keys: string[]) => keys.map((k) => body[k]).find((v) => v !== undefined && v !== null && v !== "");

/**
 * Werte aus Apple Health über einen iOS-Kurzbefehl („Inhalte von URL abrufen“, POST, JSON).
 * Authentifizierung: `Authorization: Bearer rcv_…` (oder Feld `token`). Felder (alle optional, mindestens eines):
 * `sleep` (Dauer oder Liste von Schlafphasen), `restingHr` (Schläge/min), `hrv` (ms, SDNN; Liste → Median), `date` (JJJJ-MM-TT).
 * Antwort ohne Gesundheitsdaten; nichts davon wird protokolliert.
 */
export async function POST(req: Request) {
  const ip = await clientIp();
  if (!rateLimit(`recovery-ingest:${ip}`, 30, 60_000)) return json(429, { ok: false, error: "rate_limited" });
  const raw = await req.text();
  if (raw.length > 100_000) return json(413, { ok: false, error: "too_large" });
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
    else return json(400, { ok: false, error: "invalid_body" });
  } catch {
    return json(400, { ok: false, error: "invalid_body" });
  }
  const auth = req.headers.get("authorization") ?? "";
  const token = (auth.startsWith("Bearer ") ? auth.slice(7) : typeof body.token === "string" ? body.token : "").trim();
  if (!RECOVERY_TOKEN_PATTERN.test(token)) return json(401, { ok: false, error: "unauthorized" });
  if (!rateLimit(`recovery-ingest-token:${token.slice(4, 16)}`, 20, 3_600_000)) return json(429, { ok: false, error: "rate_limited" });

  const sleepRaw = pick(body, "sleep", "sleepMinutes", "sleepHours", "schlaf");
  const sleep = inRange(sleepRaw === undefined ? null : parseDurationMinutes(sleepRaw), 0, 1080);
  const rhr = inRange(median(parseNumbers(pick(body, "restingHr", "resting_hr", "rhr", "ruhepuls"))), 25, 140);
  const hrv = inRange(median(parseNumbers(pick(body, "hrv", "hrvMs", "hrv_ms"))), 5, 300);
  const dateRaw = typeof body.date === "string" ? body.date.trim().slice(0, 10) : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null;
  if (sleep == null && rhr == null && hrv == null) return json(422, { ok: false, error: "no_values" });

  const db = createServiceClient();
  const { data, error } = await db.rpc("recovery_ingest", { p_hash: hashRecoveryToken(token), p_day: date as string, p_sleep: sleep as number, p_rhr: rhr as number, p_hrv: hrv as number });
  if (error) return json(503, { ok: false, error: "unavailable" });
  if (data === "invalid") return json(401, { ok: false, error: "unauthorized" });
  if (data === "off") return json(403, { ok: false, error: "disabled" });
  if (data === "day") return json(422, { ok: false, error: "date_out_of_range" });
  return json(200, { ok: true, saved: { sleep: sleep != null, restingHr: rhr != null, hrv: hrv != null } });
}
