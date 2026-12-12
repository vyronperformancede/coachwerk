import { NextResponse, type NextRequest } from "next/server";
import { normalizeReferralCode, REFERRAL_COOKIE } from "@/lib/growth";

/**
 * Empfehlungslink: merkt den Code 30 Tage in einem Cookie und führt zur Startseite (zwei Registrierungswege).
 * Der Code wird erst bei der Registrierung in der Datenbank geprüft; ungültige Codes werden ignoriert.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/e/[code]">) {
  const { code } = await ctx.params;
  const valid = normalizeReferralCode(code);
  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = valid ? "?empfehlung=1" : "";
  const res = NextResponse.redirect(url);
  if (valid) {
    res.cookies.set(REFERRAL_COOKIE, valid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 24 * 3600 });
  }
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
