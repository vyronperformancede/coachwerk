import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_BUCKET } from "@/server/support-files";

const noStore = { "Cache-Control": "private, no-store" };

/** Anhang über eine kurzlebige Signed URL (120 s) ausliefern; Zugriff prüft RLS (Ersteller des Tickets bzw. Plattform-Support). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/support/attachments/[id]">) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: a } = await supabase.from("support_attachments").select("path, file_name, status").eq("id", id).maybeSingle();
  if (!a || a.status !== "ready") return new NextResponse(null, { status: 404, headers: noStore });
  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage.from(SUPPORT_BUCKET).createSignedUrl(a.path, 120, download ? { download: a.file_name } : undefined);
  if (error || !data) return new NextResponse(null, { status: 404, headers: noStore });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: noStore });
}
