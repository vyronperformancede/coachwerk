import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { brand } from "@/config/brand";
import { getLocale, getMessages } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import { PwaProvider } from "@/components/pwa/pwa-provider";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${brand.productName} – Coaching-Software für Trainer und Coaches`, template: `%s · ${brand.shortName}` },
  description:
    "Kundenverwaltung, Trainings- und Ernährungspläne, Check-ins und Fortschrittsdokumentation – die Coaching-Plattform von VYRON.",
  applicationName: brand.productName,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "black-translucent" },
  icons: { icon: brand.icons.svg, apple: brand.icons.apple },
  openGraph: { siteName: brand.productName, type: "website", locale: "de_DE" },
  twitter: { card: "summary_large_image" },
};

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
