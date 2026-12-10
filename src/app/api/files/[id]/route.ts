import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { BUCKET, deleteOwnFile } from "@/server/files";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * Liefert eine private Datei über eine kurzlebige Signed URL (120 s).
 * Zugriff wird über RLS auf public.files geprüft; die URL enthält nur IDs.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: file } = await supabase.from("files").select("path, status").eq("id", id).maybeSingle();
  if (!file || file.status !== "ready") return new NextResponse(null, { status: 404, headers: noStore });
  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(file.path, 120, download ? { download: true } : undefined);
  if (error || !data) return new NextResponse(null, { status: 404, headers: noStore });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: noStore });
}

/** Eigene Datei löschen (z. B. falsches Foto vor dem Einreichen). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/files/[id]">) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const ok = await deleteOwnFile(supabase, id);
  return new NextResponse(null, { status: ok ? 204 : 404, headers: noStore });
}
