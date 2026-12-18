import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildIcs } from "@/lib/calendar";
import { brand } from "@/config/brand";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { trainingOccurrences, type TrainingSchedule } from "@/lib/workout/training-calendar";

/** Kalender-Abo: ICS-Feed über einen geheimen Link (Kalender-Apps können sich nicht anmelden). Token nie loggen. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/i, "");
  if (!rateLimit(`icsfeed:${await clientIp()}`, 60, 60_000)) return new NextResponse(null, { status: 429 });
  if (!/^[0-9a-f]{64}$/.test(token)) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("calendar_feed_events", { p_token: token });
  if (error || !data) return new NextResponse(null, { status: 404 });
  const rows = data as { id: string; title: string; startsAt: string; endsAt: string; location: string | null; meetingUrl: string | null; status: string; updatedAt: string }[];
  const host = request.nextUrl.hostname;
  // Feste Trainingszeiten (Runde 4): nur Zeiten und Programmname, je Wochentag für 8 Wochen im Voraus
  const { data: schedules } = await supabase.rpc("calendar_feed_training", { p_token: token });
  const now = new Date();
  const training = ((schedules ?? []) as unknown as TrainingSchedule[]).flatMap((s) => trainingOccurrences(s, now, "Training"));
  const ics = buildIcs([
    ...rows.map((a) => ({
      uid: `${a.id}@${host}`, start: new Date(a.startsAt), end: new Date(a.endsAt), summary: a.title, description: null,
      location: [a.location, a.meetingUrl].filter(Boolean).join(" · ") || null, url: a.meetingUrl, cancelled: a.status === "cancelled", updated: new Date(a.updatedAt),
    })),
    ...training.map((e) => ({ uid: `${e.uid}@${host}`, start: e.start, end: e.end, summary: e.summary, description: null, location: null, url: null, cancelled: false, updated: e.updated })),
  ], brand.productName).replace("METHOD:PUBLISH", `METHOD:PUBLISH\r\nX-WR-CALNAME:${brand.productName}\r\nREFRESH-INTERVAL;VALUE=DURATION:PT1H\r\nX-PUBLISHED-TTL:PT1H`);
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
