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
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
