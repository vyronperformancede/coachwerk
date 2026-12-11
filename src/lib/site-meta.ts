import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { ogLocale } from "@/i18n/config";
import { brand } from "@/config/brand";

export type SiteMetaKey = "home" | "features" | "onlineCoaches" | "personalTrainers" | "nutritionCoaches" | "pricing" | "faq" | "about" | "contact" | "help" | "changelog" | "status" | "cancel" | "withdrawal";

/** Titel, Beschreibung, Canonical und Open-Graph-Daten einer öffentlichen Seite (übersetzt). */
export async function siteMetadata(key: SiteMetaKey, path: string): Promise<Metadata> {
  const { t, locale } = await getT();
  const title = t(`site.meta.${key}.title` as MessageKey);
  const description = t(`site.meta.${key}.description` as MessageKey);
  return {
    title: key === "home" ? { absolute: `${brand.productName} – ${title}` } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title} · ${brand.productName}`, description, url: path, siteName: brand.productName, type: "website", locale: ogLocale(locale) },
    twitter: { card: "summary_large_image", title, description },
  };
}
