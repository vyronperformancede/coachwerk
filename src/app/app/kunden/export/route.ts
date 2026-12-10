import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { getActiveMembership, getPermissions, getSessionUser } from "@/server/auth";

/** CSV-Export aller sichtbaren Kunden (RLS begrenzt automatisch). */
export async function GET() {
  const user = await getSessionUser();
  const membership = user ? await getActiveMembership("staff") : null;
  if (!membership) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await getPermissions(membership.organizationId)).has("clients.export")) return new NextResponse("Forbidden", { status: 403 });

  const supabase = await createClient();
  const { data } = await supabase
    .from("clients")
    .select("client_number, first_name, last_name, email, phone, status, coaching_start, coaching_end, tags, created_at")
    .eq("organization_id", membership.organizationId)
    .order("client_number")
    .limit(10_000);
  const header = ["client_number", "first_name", "last_name", "email", "phone", "status", "coaching_start", "coaching_end", "tags", "created_at"];
  const csv = toCsv(header, (data ?? []).map((r) => header.map((h) => r[h as keyof typeof r])));
  await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: "clients.exported", p_entity_type: "client", p_metadata: { count: data?.length ?? 0 } });
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kunden-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
