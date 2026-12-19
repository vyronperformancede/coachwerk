import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { allowedOnCustomDomain, BRAND_ORG_HEADER } from "@/lib/app-branding";
import { parseUserAgent } from "@/lib/security/device-label";

/** Merkt sich 15 Minuten, dass dieser Browser für seine Sitzung schon erfasst ist (Angemeldete Geräte). */
const DEVICE_COOKIE = "cw_dev";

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

/** Hosts, die nie Coach-Domains sind (Vorschau, lokal, eigene Domains): keine Datenbankabfrage. */
function isPlatformHost(host: string) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const primary = site ? new URL(site).host : "";
  const legacy = (process.env.LEGACY_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return host === primary || host === `www.${primary}` || legacy.includes(host) || host.endsWith(".vercel.app")
    || host.startsWith("localhost") || host.startsWith("127.0.0.1") || /^[0-9.:[\]]+$/.test(host);
}

/** Coach-Domain → Organisations-ID (öffentliche RPC, 60 s im Speicher je Instanz; auch „keine Coach-Domain“ wird gemerkt). */
const hostCache = new Map<string, { org: string | null; until: number }>();
async function brandOrgForHost(rawHost: string | null): Promise<string | null> {
  const host = (rawHost ?? "").toLowerCase().replace(/:\d+$/, "");
  if (!host || isPlatformHost(host)) return null;
  const hit = hostCache.get(host);
  if (hit && hit.until > Date.now()) return hit.org;
  let org: string | null = null;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/app_branding_for_host`, {
      method: "POST",
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ p_host: host }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null; // Fehler nicht merken
    const data = (await res.json()) as { id?: unknown } | null;
    org = data && typeof data.id === "string" ? data.id : null;
  } catch { return null; }
  if (hostCache.size > 2000) hostCache.clear();
  hostCache.set(host, { org, until: Date.now() + 60_000 });
  return org;
}

export async function proxy(request: NextRequest) {
  const promo = promoRedirect(request);
  if (promo) return promo;
  // Eigene Domain eines Coaches: nur Kunden-App, Anmeldung und Rechtstexte; alles andere auf die Plattform-Domain
  const brandOrg = await brandOrgForHost(request.headers.get("host"));
  if (brandOrg) {
    const p = request.nextUrl.pathname;
    // Location absolut setzen (NextResponse.redirect kürzt Ziele mit gleichem Ursprung wie nextUrl auf relative Pfade)
    const to = (url: URL) => new NextResponse(null, { status: 307, headers: { Location: url.toString() } });
    const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
    if (p === "/") return to(new URL("/kunde", `${proto}://${request.headers.get("host")}`));
    if (!allowedOnCustomDomain(p) && process.env.NEXT_PUBLIC_SITE_URL) return to(new URL(`${p}${request.nextUrl.search}`, process.env.NEXT_PUBLIC_SITE_URL));
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  // Pfad für Layouts (z. B. Kunden-App: Coach-Seiten im persönlichen Bereich eines Selbst-Trackers sperren)
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  requestHeaders.delete(BRAND_ORG_HEADER);
  if (brandOrg) requestHeaders.set(BRAND_ORG_HEADER, brandOrg);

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
  // Angemeldete Geräte: höchstens alle 15 Minuten je Browser erfassen. Wurde die Sitzung auf einem anderen Gerät
  // abgemeldet, meldet sich auch dieser Browser ab (spätestens nach 15 Minuten).
  const sid = typeof data?.claims?.session_id === "string" ? data.claims.session_id : null;
  if (sid && request.method === "GET" && !path.startsWith("/api") && !path.startsWith("/auth")
      && request.cookies.get(DEVICE_COOKIE)?.value !== sid) {
    const d = parseUserAgent(request.headers.get("user-agent"));
    const { data: alive, error } = await supabase.rpc("touch_device", { p_browser: d.browser, p_os: d.os, p_kind: d.kind });
    if (!error && alive === false) {
      await supabase.auth.signOut({ scope: "local" });
      if (isProtected) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = "";
        url.searchParams.set("next", path);
        const redirect = NextResponse.redirect(url);
        response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
        redirect.cookies.delete(DEVICE_COOKIE);
        return redirect;
      }
    } else if (!error) {
      response.cookies.set(DEVICE_COOKIE, sid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 15 * 60 });
    }
  }
  response.headers.set("Content-Security-Policy", csp);
  // Vorschau-/Vercel-Adressen nicht indexieren: Inhalte sollen nur unter der eigenen Domain in Google erscheinen
  if (!isPrimaryHost(request.headers.get("host")) || brandOrg) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (isProtected || path.startsWith("/api") || path.startsWith("/familie/")) {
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
