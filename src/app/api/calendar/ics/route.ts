import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildIcs } from "@/lib/calendar";
import { brand } from "@/config/brand";
import { rateLimit } from "@/lib/rate-limit";

/** ICS-Export: einzelner Termin (?id=) oder alle anstehenden sichtbaren Termine. Zugriff nur angemeldet, per RLS. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse(null, { status: 401 });
  if (!rateLimit(`ics:${auth.user.id}`, 30, 60_000)) return new NextResponse(null, { status: 429 });
  const id = request.nextUrl.searchParams.get("id");
  if (id && !z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 400 });

  let q = supabase.from("appointments").select("id, title, description, starts_at, ends_at, location, location_detail, meeting_url, status, updated_at");
  q = id ? q.eq("id", id) : q.eq("status", "scheduled").gte("ends_at", new Date().toISOString()).order("starts_at").limit(500);
  const { data } = await q;
  if (id && !data?.length) return new NextResponse(null, { status: 404 });
  const host = request.nextUrl.hostname;
  const ics = buildIcs((data ?? []).map((a) => ({
    uid: `${a.id}@${host}`, start: new Date(a.starts_at), end: new Date(a.ends_at), summary: a.title,
    description: a.description, location: [a.location_detail, a.meeting_url].filter(Boolean).join(" · ") || null,
    url: a.meeting_url, cancelled: a.status === "cancelled", updated: new Date(a.updated_at),
  })), brand.productName);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${id ? "termin" : "termine"}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
