import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/app", "/kunde", "/admin", "/onboarding", "/sicherheit"];

function buildCsp(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseWs = supabase.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval': Barcode-Scanner (ZXing-WebAssembly, selbst gehostet) – erlaubt nur WASM-Kompilierung, kein eval()
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline-Style-Attribute (dynamische Breiten, Markenfarbe) erfordern 'unsafe-inline' für Styles
    "style-src 'self' 'unsafe-inline'",
    // Kartenkacheln für Laufstrecken (OpenStreetMap, siehe src/lib/running/map.ts)
    `img-src 'self' blob: data: ${supabase} https://tile.openstreetmap.org`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${supabaseWs}`,
    `media-src 'self' blob: ${supabase}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ? "upgrade-insecure-requests" : "",
  ].filter(Boolean).join("; ");
}

/**
 * - setzt pro Request eine CSP-Nonce
 * - aktualisiert die Supabase-Sitzung
 * - leitet nicht angemeldete Nutzer von geschützten Bereichen um
 * Die eigentliche Autorisierung erfolgt serverseitig (requireStaff/…) und per RLS.
 */
const PROMO_PARAM_RE = /^[A-Za-z0-9][A-Za-z0-9-]{2,29}$/;

/**
 * Gutscheinlink (?code=AI1LAUNCH bzw. ?gutschein=…): Code 30 Tage im Cookie merken und auf dieselbe Seite ohne
 * Parameter weiterleiten. Nicht unter /auth (dort ist ?code= der Supabase-Anmeldecode) und nicht unter /api.
 */
function promoRedirect(request: NextRequest): NextResponse | null {
  const path = request.nextUrl.pathname;
  if (request.method !== "GET" || path.startsWith("/auth") || path.startsWith("/api")) return null;
  const raw = request.nextUrl.searchParams.get("code") ?? request.nextUrl.searchParams.get("gutschein");
  if (!raw || !PROMO_PARAM_RE.test(raw.trim())) return null;
  const url = request.nextUrl.clone();
  url.searchParams.delete("code");
  url.searchParams.delete("gutschein");
  const res = NextResponse.redirect(url);
  res.cookies.set("cw_promo", raw.trim().toUpperCase(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 24 * 3600 });
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/** Eigene Produktionsdomain (NEXT_PUBLIC_SITE_URL); lokal (localhost) und ohne Konfiguration gilt jeder Host als eigen. */
function isPrimaryHost(host: string | null): boolean {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site || !host) return true;
  const primary = new URL(site).host;
  return host === primary || host.startsWith("localhost") || host.startsWith("127.0.0.1");
}

export async function proxy(request: NextRequest) {
  const promo = promoRedirect(request);
  if (promo) return promo;
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  // Pfad für Layouts (z. B. Kunden-App: Coach-Seiten im persönlichen Bereich eines Selbst-Trackers sperren)
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  const next = () => NextResponse.next({ request: { headers: requestHeaders } });
  let response = next();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = next();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  if (!data?.claims && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  response.headers.set("Content-Security-Policy", csp);
  // Vorschau-/Vercel-Adressen nicht indexieren: Inhalte sollen nur unter der eigenen Domain in Google erscheinen
  if (!isPrimaryHost(request.headers.get("host"))) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (isProtected || path.startsWith("/api")) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|branding/|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
