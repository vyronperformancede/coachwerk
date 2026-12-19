import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/kunde", "/admin", "/onboarding", "/api", "/auth", "/einladung", "/passwort-neu", "/offline", "/bewerbung", "/demo", "/familie"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
