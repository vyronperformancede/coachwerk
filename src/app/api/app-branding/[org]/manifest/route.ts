import { NextResponse } from "next/server";
import { brand } from "@/config/brand";
import { appIconUrl } from "@/lib/app-branding";
import { loadAppBranding } from "@/server/app-branding";

/**
 * Web-App-Manifest der Kunden-App im Coach-Branding (Name und Icon auf dem Startbildschirm).
 * Öffentlich: Browser laden Manifeste ohne Anmelde-Cookies. Ohne Business-Branding: Standard-Manifest.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/app-branding/[org]/manifest">) {
  const { org } = await ctx.params;
  const b = /^[0-9a-f-]{36}$/.test(org) ? await loadAppBranding(org) : null;
  if (!b) return NextResponse.redirect(new URL("/manifest.webmanifest", _req.url));
  const icons = b.iconPath
    ? [
        { src: appIconUrl(b.iconPath, 192), sizes: "192x192", type: "image/png" },
        { src: appIconUrl(b.iconPath, 512), sizes: "512x512", type: "image/png" },
        { src: appIconUrl(b.iconPath, 512, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
      ]
    : [
        { src: brand.icons.png192, sizes: "192x192", type: "image/png" },
        { src: brand.icons.png512, sizes: "512x512", type: "image/png" },
        { src: brand.icons.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ];
  const manifest = {
    // eigene ID: auf der Plattform-Domain als eigene App neben „A-I-1“ installierbar
    id: `/kunde?app=${b.orgId}`,
    name: b.appName,
    short_name: b.appName.slice(0, 12),
    description: b.orgName,
    start_url: "/kunde",
    scope: "/",
    display: "standalone",
    background_color: brand.themeColor,
    theme_color: brand.themeColor,
    icons,
  };
  return new NextResponse(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
