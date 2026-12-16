import Link from "next/link";
import { LogoFull } from "@/components/brand/logo";
import { LocaleButtons } from "@/components/site/locale-switcher";
import { locales, type Locale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { BrandStyle } from "@/components/brand/brand-style";
import { brandedMetadata, loadHostBranding } from "@/server/app-branding";

/** Eigene Domain eines Coaches: Anmeldung im Coach-Branding (Name, Icon, Manifest). */
export async function generateMetadata(): Promise<Metadata> {
  const b = await loadHostBranding();
  return b ? brandedMetadata(b) : {};
}

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getT();
  const hostBrand = await loadHostBranding();
  const names = Object.fromEntries(locales.map((l) => [l, t(`common.localeNames.${l}`)])) as Record<Locale, string>;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      {hostBrand && <BrandStyle accent={hostBrand.accent} />}
      {hostBrand ? (
        <Link href="/kunde" className="mb-6 flex min-h-11 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- öffentliche, bereits optimierte WebP-Datei des Coaches */}
          {hostBrand.logoUrl ? <img src={hostBrand.logoUrl} alt={hostBrand.appName} className="h-16 w-auto max-w-[260px] object-contain" />
            : <span className="text-2xl font-semibold text-gold">{hostBrand.appName}</span>}
        </Link>
      ) : (
        <Link href="/" className="mb-6">
          <LogoFull width={190} priority />
        </Link>
      )}
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">{children}</div>
      <LocaleButtons current={locale} label={t("site.nav.language")} names={names} className="mt-4" />
      {hostBrand && <p className="mt-3 text-[10px] tracking-wider text-fg-3">{brand.poweredBy}</p>}
    </main>
  );
}
