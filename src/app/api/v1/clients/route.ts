import { NextResponse } from "next/server";
import { apiError, CLIENT_COLUMNS, list, pageParams, readJson, withApi } from "@/server/api/handler";
import { clientCreate } from "@/server/api/schemas";

export const dynamic = "force-dynamic";

/** Kunden (nur Stammdaten, keine Gesundheitsdaten). Testschlüssel sehen ausschließlich Demo-Kunden. */
export async function GET(req: Request) {
  return withApi(req, "clients:read", async ({ db, orgId, mode }) => {
    const url = new URL(req.url);
    const { limit, offset } = pageParams(url);
    let q = db.from("clients").select(CLIENT_COLUMNS).eq("organization_id", orgId).eq("is_demo", mode === "test")
      .order("created_at", { ascending: true }).order("id").range(offset, offset + limit);
    const status = url.searchParams.get("status");
    if (status) q = q.eq("status", status as never);
    const email = url.searchParams.get("email");
    if (email) q = q.eq("email", email.toLowerCase());
    const since = url.searchParams.get("updated_since");
    if (since) {
      if (Number.isNaN(Date.parse(since))) return apiError(400, "invalid_parameter", "updated_since must be an ISO date.");
      q = q.gte("updated_at", new Date(since).toISOString());
    }
    const { data, error } = await q;
    if (error) return apiError(400, "invalid_parameter", "Invalid filter.");
    return list(data, limit, offset);
  });
}

export async function POST(req: Request) {
  return withApi(req, "clients:write", async ({ db, orgId, mode }) => {
    const parsed = clientCreate.safeParse(await readJson(req));
    if (!parsed.success) return apiError(422, "validation_failed", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300));
    const body = parsed.data;
    const status = body.status ?? "prospect";
    if (["onboarding", "active"].includes(status) && !(await db.rpc("api_can_activate_client", { p_org: orgId })).data) {
      return apiError(403, "plan_limit", "The active client limit of the current plan is reached.");
    }
    const id = crypto.randomUUID();
    const { error } = await db.from("clients").insert({ id, organization_id: orgId, is_demo: mode === "test", ...body, status, tags: body.tags ?? [] });
    if (error) return apiError(error.code === "23505" ? 409 : 422, error.code === "23505" ? "conflict" : "validation_failed", error.code === "23505" ? "A client with this email already exists." : "Could not create client.");
    const { data } = await db.from("clients").select(CLIENT_COLUMNS).eq("id", id).single();
    return NextResponse.json({ data }, { status: 201 });
  });
}
