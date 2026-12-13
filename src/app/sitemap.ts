import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";
import { helpAreas, helpArticles } from "@/content/help/registry";
import { guides } from "@/content/ratgeber/registry";

const PAGES: [string, number][] = [
  ["", 1], ["/funktionen", 0.9], ["/preise", 0.9], ["/fuer-online-coaches", 0.8], ["/fuer-personal-trainer", 0.8], ["/fuer-ernaehrungscoaches", 0.8],
  ["/rechner", 0.8], ["/rechner/kalorienbedarf", 0.8], ["/rechner/makros", 0.8], ["/rechner/koerperfett", 0.8],
  ["/ratgeber", 0.8], ["/faq", 0.7], ["/hilfe", 0.6], ["/ueber-uns", 0.5], ["/kontakt", 0.5], ["/neuerungen", 0.4], ["/status", 0.2], ["/registrieren", 0.6],
  ["/impressum", 0.2], ["/datenschutz", 0.2], ["/agb", 0.2], ["/avv", 0.1], ["/widerruf", 0.1], ["/kuendigung", 0.1],
];

const BUILT_AT = new Date();

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");
  // Hilfe-Center: öffentliche Bereiche und Anleitungen (Admin-Bereich nicht, er ist nur für Super-Admins gedacht)
  const help: [string, number][] = [
    ...helpAreas.filter((a) => a !== "admin").map((a): [string, number] => [`/hilfe/${a}`, 0.5]),
    ...guides.map((g): [string, number] => [`/ratgeber/${g.slug}`, 0.7]),
    ...helpArticles.filter((a) => a.area !== "admin").map((a): [string, number] => [`/hilfe/${a.area}/${a.slug}`, 0.4]),
  ];
  // Stand = Zeitpunkt des Deployments (Inhalte ändern sich nur mit neuen Versionen)
  const lastModified = BUILT_AT;
  return [...PAGES, ...help].map(([p, priority]) => ({ url: `${base}${p}`, lastModified, changeFrequency: "monthly", priority }));
}
