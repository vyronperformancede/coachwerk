import type { NextConfig } from "next";
import pkg from "./package.json";

// Versionsinformationen (zur Build-Zeit eingebettet; dienen auch als Cache-Version des Service Workers)
const buildTime = new Date().toISOString();

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(self), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Domain-Umzug: Alte Adressen (LEGACY_HOSTS, kommagetrennt, z. B. "coachwerk.vyronshop.de") leiten dauerhaft (301)
 * auf NEXT_PUBLIC_SITE_URL weiter – Pfad und Parameter bleiben erhalten. Ausgenommen ist /api: Stripe-Webhooks und
 * Cron-Aufrufe folgen keiner Weiterleitung. Ohne LEGACY_HOSTS passiert nichts (Wirkung erst nach neuem Deployment).
 */
function legacyHostRedirects() {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const hosts = (process.env.LEGACY_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (!site || !hosts.length) return [];
  const primary = new URL(site).host;
  return hosts.filter((h) => h !== primary).map((host) => ({
    source: "/:path((?!api(?:/|$)).*)",
    has: [{ type: "host" as const, value: host.replace(/\./g, "\\.") }],
    destination: `${site}/:path`,
    statusCode: 301 as const,
  }));
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version, NEXT_PUBLIC_BUILD_TIME: buildTime },
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // Zur Laufzeit gelesene Dateien in den Server-Build aufnehmen (z. B. Vercel/Standalone)
  outputFileTracingIncludes: {
    "/impressum": ["./docs/legal/**/*"],
    "/agb": ["./docs/legal/**/*"],
    "/datenschutz": ["./docs/legal/**/*"],
    "/avv": ["./docs/legal/**/*"],
    "/nutzungsbedingungen": ["./docs/legal/**/*"],
    "/widerruf": ["./docs/legal/**/*"],
    "/neuerungen": ["./CHANGELOG.md"],
    "/opengraph-image": ["./assets/brand/og-logo.png"],
    "/hilfe/[bereich]/pdf": ["./assets/help-pdf/*.pdf"],
    "/kunde/fortschritt/teilen/bild": ["./assets/brand/ai1/header-horizontal.png", "./assets/fonts/*.woff"],
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async redirects() {
    return legacyHostRedirects();
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Versionierte Fremdbibliotheken (z. B. KI-Formcheck-Modell, ~20 MB): einmal laden, danach aus dem Browser-Cache
      { source: "/vendor/:dir(mediapipe-[0-9.]+)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
