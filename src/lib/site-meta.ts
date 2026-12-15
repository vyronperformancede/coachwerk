import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { ogLocale } from "@/i18n/config";
import { brand } from "@/config/brand";

export type SiteMetaKey = "home" | "features" | "onlineCoaches" | "personalTrainers" | "nutritionCoaches" | "pricing" | "faq" | "about" | "contact" | "help" | "changelog" | "guides" | "status" | "cancel" | "withdrawal"
  | "imprint" | "privacy" | "terms" | "termsOfUse" | "dpa" | "signup";

/** Titel, Beschreibung, Canonical und Open-Graph-Daten einer öffentlichen Seite (übersetzt). */
export const siteMetadata = (key: SiteMetaKey, path: string) => pageMetadataFrom(`site.meta.${key}`, path, key === "home");

/** Wie siteMetadata, aber mit beliebigem Schlüsselpräfix (`<prefix>.title`, `<prefix>.description`). */
export async function pageMetadataFrom(prefix: string, path: string, absoluteTitle = false): Promise<Metadata> {
  const { t, locale } = await getT();
  const title = t(`${prefix}.title` as MessageKey);
  const description = t(`${prefix}.description` as MessageKey);
  return {
    // Startseite: Suchbegriff vorn, Marke hinten (Google kürzt lange Titel nach ca. 60 Zeichen)
    title: absoluteTitle ? { absolute: `${title} | ${brand.productName}` } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title} · ${brand.productName}`, description, url: path, siteName: brand.productName, type: "website", locale: ogLocale(locale) },
    twitter: { card: "summary_large_image", title, description },
  };
}
