import { apiError, list, pageParams, withApi } from "@/server/api/handler";

export const dynamic = "force-dynamic";

/** Termine im Zeitraum (?from, ?to; Standard: ab jetzt 30 Tage). Ohne Beschreibung und Meeting-Links. */
export async function GET(req: Request) {
  return withApi(req, "appointments:read", async ({ db, orgId, mode }) => {
    const url = new URL(req.url);
    const { limit, offset } = pageParams(url);
    const from = url.searchParams.get("from") ?? new Date().toISOString();
    const to = url.searchParams.get("to") ?? new Date(Date.now() + 30 * 86_400_000).toISOString();
    if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return apiError(400, "invalid_parameter", "from/to must be ISO dates.");
    const { data, error } = await db.from("appointments")
      .select("id, title, kind, client_id, starts_at, ends_at, status, location, created_at, clients!inner(is_demo)")
      .eq("organization_id", orgId).eq("clients.is_demo", mode === "test")
      .gte("starts_at", new Date(from).toISOString()).lt("starts_at", new Date(to).toISOString())
      .order("starts_at").order("id").range(offset, offset + limit);
    if (error) return apiError(400, "invalid_parameter", "Invalid filter.");
    return list(data.map(({ clients: _c, ...a }) => { void _c; return a; }), limit, offset);
  });
}
