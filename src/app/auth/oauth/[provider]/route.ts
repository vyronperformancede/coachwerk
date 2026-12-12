import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, safeNext } from "@/lib/request";
import { isOAuthProvider, parseProviders, SIGNUP_INTENT_COOKIE } from "@/lib/oauth";

/**
 * Startet die Anmeldung bei Google/Apple (PKCE). Nur wenn der Schalter des Anbieters aktiv ist.
 * Als normaler Link (GET), damit die Weiterleitung zum Anbieter nicht an der CSP „form-action 'self'“ scheitert.
 * Die auf der Registrierungsseite gewählte Kontoart wird 10 Minuten in einem Cookie gemerkt (Vorauswahl beim Abschluss).
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/auth/oauth/[provider]">) {
  const { provider } = await ctx.params;
  const fail = (code: string) => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?error=${code}`;
    return NextResponse.redirect(url);
  };
  if (!isOAuthProvider(provider)) return fail("oauth");
  if (!rateLimit(`oauth:${await clientIp()}`, 20, 60_000)) return fail("rate");

  const supabase = await createClient();
  const enabled = parseProviders((await supabase.rpc("oauth_providers_enabled")).data);
  if (!enabled.includes(provider)) return fail("oauth");

  const sp = request.nextUrl.searchParams;
  const next = safeNext(sp.get("next"), "/app");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
      ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : { scopes: "name email" }),
    },
  });
  if (error || !data.url) return fail("oauth");

  const res = NextResponse.redirect(data.url);
  const art = sp.get("art");
  if (art === "self" || art === "coach") {
    res.cookies.set(SIGNUP_INTENT_COOKIE, art, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  }
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
