import { NextResponse } from "next/server";
import { apiError, CLIENT_COLUMNS, readJson, UUID_RE, withApi } from "@/server/api/handler";
import { clientUpdate } from "@/server/api/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/clients/[id]">) {
  const { id } = await ctx.params;
  return withApi(req, "clients:read", async ({ db, orgId, mode }) => {
    if (!UUID_RE.test(id)) return apiError(404, "not_found", "Client not found.");
    const { data } = await db.from("clients").select(CLIENT_COLUMNS).eq("id", id).eq("organization_id", orgId).eq("is_demo", mode === "test").maybeSingle();
    return data ? NextResponse.json({ data }) : apiError(404, "not_found", "Client not found.");
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/v1/clients/[id]">) {
  const { id } = await ctx.params;
  return withApi(req, "clients:write", async ({ db, orgId, mode }) => {
    if (!UUID_RE.test(id)) return apiError(404, "not_found", "Client not found.");
    const parsed = clientUpdate.safeParse(await readJson(req));
    if (!parsed.success) return apiError(422, "validation_failed", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300));
    const { data: current } = await db.from("clients").select("status").eq("id", id).eq("organization_id", orgId).eq("is_demo", mode === "test").maybeSingle();
    if (!current) return apiError(404, "not_found", "Client not found.");
    const next = parsed.data.status;
    if (next && ["onboarding", "active"].includes(next) && !["invited", "onboarding", "active"].includes(current.status)
        && !(await db.rpc("api_can_activate_client", { p_org: orgId })).data) {
      return apiError(403, "plan_limit", "The active client limit of the current plan is reached.");
    }
    if (Object.keys(parsed.data).length) {
      const { error } = await db.from("clients").update(parsed.data).eq("id", id).eq("organization_id", orgId);
      if (error) return apiError(error.code === "23505" ? 409 : 422, error.code === "23505" ? "conflict" : "validation_failed", "Could not update client.");
    }
    const { data } = await db.from("clients").select(CLIENT_COLUMNS).eq("id", id).single();
    return NextResponse.json({ data });
  });
}
