import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ein-Klick-Abmeldung aus dem Mailprogramm (RFC 8058: POST an die List-Unsubscribe-Adresse). */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t") ?? "";
  if (!UUID.test(token)) return new NextResponse(null, { status: 400 });
  if (!rateLimit(`nl:${await clientIp()}`, 30, 10 * 60_000)) return new NextResponse(null, { status: 429 });
  const supabase = await createClient();
  const { error } = await supabase.rpc("newsletter_unsubscribe", { p_token: token });
  return new NextResponse(null, { status: error ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}

/** Aufruf im Browser: zur Bestätigungsseite (GET meldet nie ab, Link-Vorschauen bleiben folgenlos). */
export function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/newsletter/abmelden";
  return NextResponse.redirect(url, { status: 303 });
}
