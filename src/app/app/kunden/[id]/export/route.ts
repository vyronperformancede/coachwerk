import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { exportClientData, jsonDownload } from "@/server/privacy";
import { rateLimit } from "@/lib/rate-limit";

/** Kundendatenexport für berechtigte Teammitglieder (clients.export), protokolliert im Audit-Log. */
export async function GET(_req: Request, ctx: RouteContext<"/app/kunden/[id]/export">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse("Not Found", { status: 404 });
  const { membership, permissions } = await requireStaff();
  if (!permissions.has("clients.export")) return new NextResponse("Forbidden", { status: 403 });
  if (!rateLimit(`client-export:${membership.memberId}`, 20, 10 * 60_000)) return new NextResponse("Too Many Requests", { status: 429 });
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("*").eq("id", id).eq("organization_id", membership.organizationId).maybeSingle();
  if (!client) return new NextResponse("Not Found", { status: 404 });
  const { error } = await supabase.rpc("audit_client_export", { p_client: id });
  if (error) return new NextResponse("Forbidden", { status: 403 });
  const data = await exportClientData(supabase, [id], { includeInternalNotes: permissions.has("clients.notes_internal") });
  return jsonDownload({ exported_at: new Date().toISOString(), client, ...data }, "kunde");
}
