import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.productName,
    short_name: brand.shortName,
    description: brand.tagline,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: brand.themeColor,
    theme_color: brand.themeColor,
    lang: "de",
    icons: [
      { src: brand.icons.png192, sizes: "192x192", type: "image/png" },
      { src: brand.icons.png512, sizes: "512x512", type: "image/png" },
      // Rund/abgerundet zugeschnittene Android-Icons (Safe-Zone geprüft, siehe scripts/generate-icons.mjs)
      { src: brand.icons.maskable192, sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: brand.icons.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
