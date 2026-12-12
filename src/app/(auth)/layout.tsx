import Link from "next/link";
import { LogoFull } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getT();
  const localeNames = { de: t("common.localeNames.de"), en: t("common.localeNames.en"), tr: t("common.localeNames.tr") };
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-3 top-3">
        <LocaleSwitcher current={locale} label={t("common.language")} names={localeNames} />
      </div>
      <Link href="/" className="mb-6">
        <LogoFull width={190} priority />
      </Link>
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">{children}</div>
    </main>
  );
}
