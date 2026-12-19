import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { hashWidgetToken, WIDGET_TOKEN_PATTERN } from "@/lib/native/widget-token";
import { isoDateInTz } from "@/lib/training-schedule";

export const dynamic = "force-dynamic";

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Knöpfe in den iPhone-Widgets (App 1.1, iOS 17+): `Authorization: Bearer wgt_…`.
 * Body `{ kind: "water", ml }` oder `{ kind: "habit", id, done }`. Datum = heute in der Zeitzone der Organisation.
 */
export async function POST(req: Request) {
  const ip = await clientIp();
  if (!rateLimit(`widget-action:${ip}`, 30, 60_000)) return json(429, { ok: false, error: "rate_limited" });
  const raw = await req.text();
  if (raw.length > 1_000) return json(413, { ok: false, error: "too_large" });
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
  if (!WIDGET_TOKEN_PATTERN.test(token)) return json(401, { ok: false, error: "unauthorized" });
  if (!rateLimit(`widget-action-token:${token.slice(4, 16)}`, 20, 60_000)) return json(429, { ok: false, error: "rate_limited" });

  const kind = body.kind === "water" || body.kind === "habit" ? body.kind : null;
  const ml = typeof body.ml === "number" && Number.isInteger(body.ml) ? body.ml : null;
  const habit = typeof body.id === "string" && UUID.test(body.id) ? body.id : null;
  if (!kind || (kind === "water" && (ml == null || ml < 50 || ml > 2000)) || (kind === "habit" && !habit)) return json(422, { ok: false, error: "invalid" });

  const db = createServiceClient();
  const hash = hashWidgetToken(token);
  const { data: row } = await db.from("widget_tokens").select("organization_id").eq("token_hash", hash).maybeSingle();
  if (!row) return json(401, { ok: false, error: "unauthorized" });
  const { data: org } = await db.from("organizations").select("timezone").eq("id", row.organization_id).maybeSingle();
  const date = isoDateInTz(new Date(), org?.timezone ?? "Europe/Berlin");
  const { data, error } = await db.rpc("widget_action", {
    p_hash: hash, p_kind: kind, p_date: date, p_ml: (ml ?? 0) as number, p_habit: habit as string, p_done: body.done === true,
  });
  if (error) return json(503, { ok: false, error: "unavailable" });
  if (data === "invalid") return json(422, { ok: false, error: "invalid" });
  if (data === "off") return json(403, { ok: false, error: "disabled" });
  return json(200, { ok: true });
}
