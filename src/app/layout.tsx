import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { brand } from "@/config/brand";
import { getLocale, getMessages, getT } from "@/i18n/server";
import { ogLocale } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { PwaProvider } from "@/components/pwa/pwa-provider";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;

/** Standard-Metadaten (übersetzt); Seiten setzen ihren Titel über pageMetadata()/siteMetadata(). */
export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  return {
    metadataBase: new URL(siteUrl),
    title: { default: `${brand.productName} – ${t("site.meta.home.title")}`, template: `%s · ${brand.shortName}` },
    description: t("site.meta.home.description"),
    applicationName: brand.productName,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "black-translucent" },
    // /favicon.ico kommt aus src/app/favicon.ico (identisch mit brand.icons.favicon)
    icons: {
      icon: [
        { url: brand.icons.png16, sizes: "16x16", type: "image/png" },
        { url: brand.icons.png32, sizes: "32x32", type: "image/png" },
        { url: brand.icons.png48, sizes: "48x48", type: "image/png" },
        { url: brand.icons.png192, sizes: "192x192", type: "image/png" },
      ],
      apple: { url: brand.icons.apple, sizes: "180x180" },
    },
    openGraph: { siteName: brand.productName, type: "website", locale: ogLocale(locale) },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  themeColor: brand.themeColor,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await getMessages(locale);
  const theme = (await cookies()).get("cw_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang={locale} data-theme={theme} className="h-full antialiased">
      <body className="min-h-full bg-bg text-fg">
        <I18nProvider messages={messages} locale={locale}>
          {children}
          <PwaProvider />
        </I18nProvider>
      </body>
    </html>
  );
}
