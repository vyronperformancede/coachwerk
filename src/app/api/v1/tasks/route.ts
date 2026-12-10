import { NextResponse } from "next/server";
import { apiError, list, pageParams, readJson, withApi } from "@/server/api/handler";
import { taskCreate } from "@/server/api/schemas";

export const dynamic = "force-dynamic";
const TASK_COLUMNS = "id, title, client_id, audience, status, priority, due_at, completed_at, created_at, updated_at";

/** Team-Aufgaben. Testschlüssel: nur Aufgaben zu Demo-Kunden. */
export async function GET(req: Request) {
  return withApi(req, "tasks:read", async ({ db, orgId, mode }) => {
    const url = new URL(req.url);
    const { limit, offset } = pageParams(url);
    let q = db.from("tasks").select(`${TASK_COLUMNS}, clients(is_demo)`).eq("organization_id", orgId).eq("audience", "team")
      .order("created_at").order("id").range(offset, offset + limit);
    if (mode === "test") q = q.not("client_id", "is", null).eq("clients.is_demo", true);
    const status = url.searchParams.get("status");
    if (status) q = q.eq("status", status);
    const { data, error } = await q;
    if (error) return apiError(400, "invalid_parameter", "Invalid filter.");
    const rows = data.filter((t) => mode === "live" ? !t.clients?.is_demo : t.clients?.is_demo === true);
    return list(rows.map(({ clients: _c, ...t }) => { void _c; return t; }), limit, offset);
  });
}

export async function POST(req: Request) {
  return withApi(req, "tasks:write", async ({ db, orgId, mode }) => {
    const parsed = taskCreate.safeParse(await readJson(req));
    if (!parsed.success) return apiError(422, "validation_failed", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300));
    const b = parsed.data;
    if (mode === "test" && !b.client_id) return apiError(422, "validation_failed", "Test keys can only create tasks for demo clients (client_id required).");
    if (b.client_id) {
      const { data: c } = await db.from("clients").select("id").eq("id", b.client_id).eq("organization_id", orgId).eq("is_demo", mode === "test").maybeSingle();
      if (!c) return apiError(422, "validation_failed", "client_id: unknown client.");
    }
    const id = crypto.randomUUID();
    const { error } = await db.from("tasks").insert({ id, organization_id: orgId, audience: "team", source_type: "api", ...b });
    if (error) return apiError(422, "validation_failed", "Could not create task.");
    const { data } = await db.from("tasks").select(TASK_COLUMNS).eq("id", id).single();
    return NextResponse.json({ data }, { status: 201 });
  });
}
