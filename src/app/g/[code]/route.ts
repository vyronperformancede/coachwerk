import { NextResponse, type NextRequest } from "next/server";
import { normalizePromoCode, PROMO_COOKIE, PROMO_COOKIE_MAX_AGE } from "@/lib/promo";

/**
 * Kurzer Gutscheinlink (/g/AI1LAUNCH, z. B. für die Instagram-Bio): merkt den Code 30 Tage und führt zur Preisseite.
 * Geprüft wird der Code erst bei Anzeige und Abschluss; ungültige Codes werden dort ignoriert.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/g/[code]">) {
  const { code } = await ctx.params;
  const valid = normalizePromoCode(code);
  const url = request.nextUrl.clone();
  url.pathname = "/preise";
  url.search = "";
  const res = NextResponse.redirect(url);
  if (valid) res.cookies.set(PROMO_COOKIE, valid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: PROMO_COOKIE_MAX_AGE });
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
