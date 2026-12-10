import { list, pageParams, withApi } from "@/server/api/handler";

export const dynamic = "force-dynamic";

/** Interessenten (nur Kontaktdaten und Status, nie Formularantworten). Testschlüssel erhalten keine echten Leads. */
export async function GET(req: Request) {
  return withApi(req, "leads:read", async ({ db, orgId, mode }) => {
    const { limit, offset } = pageParams(new URL(req.url));
    if (mode === "test") return list([], limit, offset);
    const { data } = await db.from("leads").select("id, first_name, last_name, email, phone, status, source, converted_client_id, created_at, updated_at")
      .eq("organization_id", orgId).order("created_at").order("id").range(offset, offset + limit);
    return list(data ?? [], limit, offset);
  });
}
