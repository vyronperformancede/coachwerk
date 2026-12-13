import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { EXERCISE_VIDEO_BUCKET } from "@/server/exercise-videos";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * Liefert ein eigenes Übungsvideo über eine Signed URL. Zugriff über RLS auf exercise_media
 * (Mitglieder der Organisation, nur fertig geprüfte Uploads). Eine Stunde gültig, damit längeres
 * Abspielen und Spulen (Range-Anfragen) nicht abbricht.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/exercise-videos/[id]">) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404, headers: noStore });
  const supabase = await createClient();
  const { data: m } = await supabase.from("exercise_media").select("storage_path, status").eq("id", id).maybeSingle();
  if (!m?.storage_path || m.status !== "ready") return new NextResponse(null, { status: 404, headers: noStore });
  const { data, error } = await supabase.storage.from(EXERCISE_VIDEO_BUCKET).createSignedUrl(m.storage_path, 3600);
  if (error || !data) return new NextResponse(null, { status: 404, headers: noStore });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: noStore });
}
