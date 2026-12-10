import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;
  return ["", "/registrieren", "/login", "/impressum", "/datenschutz", "/agb"].map((p) => ({ url: `${base}${p}`, changeFrequency: "monthly" }));
}
