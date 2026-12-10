import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.productName,
    short_name: brand.shortName,
    description: "Coaching-Plattform von VYRON",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: brand.themeColor,
    theme_color: brand.themeColor,
    lang: "de",
    icons: [
      { src: brand.icons.svg, sizes: "any", type: "image/svg+xml" },
      { src: brand.icons.png192, sizes: "192x192", type: "image/png" },
      { src: brand.icons.png512, sizes: "512x512", type: "image/png" },
      { src: brand.icons.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
