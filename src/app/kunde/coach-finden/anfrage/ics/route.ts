import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildIcs } from "@/lib/calendar";
import { brand } from "@/config/brand";
import { rateLimit } from "@/lib/rate-limit";
import type { MyCoachRequest } from "@/server/marketplace";

/** Kalendereintrag (.ics) für das vereinbarte Kennenlerngespräch des angemeldeten Nutzers. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse(null, { status: 401 });
  if (!rateLimit(`ics-request:${auth.user.id}`, 30, 60_000)) return new NextResponse(null, { status: 429 });
  const { data } = await supabase.rpc("my_coach_request");
  const r = data as unknown as MyCoachRequest | null;
  if (!r || r.status !== "scheduled" || !r.startsAt || !r.endsAt) return new NextResponse(null, { status: 404 });
  const ics = buildIcs([{
    uid: `req-${r.id}@${request.nextUrl.hostname}`, start: new Date(r.startsAt), end: new Date(r.endsAt),
    summary: `${brand.productName}: ${r.coachName}`, description: r.proposalNote, location: r.meetingUrl, url: r.meetingUrl, cancelled: false,
  }], brand.productName);
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="kennenlerngespraech.ics"', "Cache-Control": "private, no-store" },
  });
}
