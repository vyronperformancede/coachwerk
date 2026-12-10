import { list, pageParams, withApi } from "@/server/api/handler";

export const dynamic = "force-dynamic";

/** Kundengruppen (Name und Beschreibung; Mitglieder nur als IDs, im Testmodus nur Demo-Kunden). */
export async function GET(req: Request) {
  return withApi(req, "groups:read", async ({ db, orgId, mode }) => {
    const { limit, offset } = pageParams(new URL(req.url));
    const { data } = await db.from("client_groups").select("id, name, description, created_at, client_group_members(client_id, clients!inner(is_demo))")
      .eq("organization_id", orgId).order("created_at").order("id").range(offset, offset + limit);
    return list((data ?? []).map((g) => ({
      id: g.id, name: g.name, description: g.description, created_at: g.created_at,
      client_ids: g.client_group_members.filter((m) => m.clients.is_demo === (mode === "test")).map((m) => m.client_id),
    })), limit, offset);
  });
}
