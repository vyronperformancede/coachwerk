import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { hashRecoveryToken, RECOVERY_TOKEN_PATTERN } from "@/lib/recovery/token";

export const dynamic = "force-dynamic";

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Live-Puls von der Apple Watch (iPhone-App 1.1) während eines Trainings.
 * `Authorization: Bearer rcv_…` (App-Schlüssel der Erholungsampel). Body: `{ bpm, startedAt? }` oder `{ end: true }`.
 * Nichts davon wird protokolliert; gespeichert ist nur der letzte Wert.
 */
export async function POST(req: Request) {
  const ip = await clientIp();
  if (!rateLimit(`live-pulse:${ip}`, 30, 60_000)) return json(429, { ok: false, error: "rate_limited" });
  const raw = await req.text();
  if (raw.length > 2_000) return json(413, { ok: false, error: "too_large" });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { ok: false, error: "invalid_body" });
    body = parsed as Record<string, unknown>;
  } catch {
    return json(400, { ok: false, error: "invalid_body" });
  }
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!RECOVERY_TOKEN_PATTERN.test(token)) return json(401, { ok: false, error: "unauthorized" });
  if (!rateLimit(`live-pulse-token:${token.slice(4, 16)}`, 20, 60_000)) return json(429, { ok: false, error: "rate_limited" });

  const end = body.end === true;
  const bpm = typeof body.bpm === "number" && Number.isFinite(body.bpm) ? Math.round(body.bpm) : null;
  if (!end && (bpm == null || bpm < 30 || bpm > 240)) return json(422, { ok: false, error: "invalid_bpm" });
  const started = typeof body.startedAt === "string" && !Number.isNaN(Date.parse(body.startedAt)) ? new Date(body.startedAt).toISOString() : null;

  const db = createServiceClient();
  const { data, error } = await db.rpc("live_pulse_ingest", { p_hash: hashRecoveryToken(token), p_bpm: bpm as number, p_started: started as string, p_end: end });
  if (error) return json(503, { ok: false, error: "unavailable" });
  if (data === "invalid") return json(401, { ok: false, error: "unauthorized" });
  if (data === "off") return json(403, { ok: false, error: "disabled" });
  return json(200, { ok: true });
}
