import { NextResponse } from "next/server";
import { apiError, readJson, UUID_RE, withApi } from "@/server/api/handler";
import { taskUpdate } from "@/server/api/schemas";

export const dynamic = "force-dynamic";
const TASK_COLUMNS = "id, title, client_id, audience, status, priority, due_at, completed_at, created_at, updated_at";

export async function PATCH(req: Request, ctx: RouteContext<"/api/v1/tasks/[id]">) {
  const { id } = await ctx.params;
  return withApi(req, "tasks:write", async ({ db, orgId, mode }) => {
    if (!UUID_RE.test(id)) return apiError(404, "not_found", "Task not found.");
    const parsed = taskUpdate.safeParse(await readJson(req));
    if (!parsed.success) return apiError(422, "validation_failed", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300));
    const { data: t } = await db.from("tasks").select("id, clients(is_demo)").eq("id", id).eq("organization_id", orgId).eq("audience", "team").maybeSingle();
    if (!t || (t.clients?.is_demo === true) !== (mode === "test")) return apiError(404, "not_found", "Task not found.");
    const patch = { ...parsed.data, ...(parsed.data.status ? { completed_at: parsed.data.status === "done" ? new Date().toISOString() : null } : {}) };
    const { error } = await db.from("tasks").update(patch).eq("id", id).eq("organization_id", orgId);
    if (error) return apiError(422, "validation_failed", "Could not update task.");
    const { data } = await db.from("tasks").select(TASK_COLUMNS).eq("id", id).single();
    return NextResponse.json({ data });
  });
}
