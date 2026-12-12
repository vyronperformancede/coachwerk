import Link from "next/link";
import { LogoFull } from "@/components/brand/logo";
import { LocaleButtons } from "@/components/site/locale-switcher";
import { locales, type Locale } from "@/i18n/config";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getT();
  const names = Object.fromEntries(locales.map((l) => [l, t(`common.localeNames.${l}`)])) as Record<Locale, string>;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-6">
        <LogoFull width={190} priority />
      </Link>
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">{children}</div>
      <LocaleButtons current={locale} label={t("site.nav.language")} names={names} className="mt-4" />
    </main>
  );
}
