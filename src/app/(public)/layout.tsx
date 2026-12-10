import Link from "next/link";
import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" aria-label={brand.productName}><Logo compact /></Link>
          <nav className="flex items-center gap-2" aria-label="Hauptnavigation">
            <Link href="/#funktionen" className="hidden px-3 py-2 text-sm text-fg-2 hover:text-fg sm:block">{t("marketing.nav.features")}</Link>
            <Link href="/login" className="px-3 py-2 text-sm text-fg-2 hover:text-fg">{t("marketing.nav.login")}</Link>
            <ButtonLink href="/registrieren" size="sm">{t("marketing.nav.start")}</ButtonLink>
          </nav>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-line bg-bg-2">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-fg-2 sm:flex-row sm:justify-between">
          <div>
            <Logo compact />
            <p className="mt-3 text-xs text-fg-3">{t("marketing.footer.rights", { year: new Date().getFullYear() })}</p>
          </div>
          <nav aria-label={t("marketing.footer.legal")} className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/impressum" className="hover:text-fg">{t("marketing.footer.imprint")}</Link>
            <Link href="/datenschutz" className="hover:text-fg">{t("marketing.footer.privacy")}</Link>
            <Link href="/agb" className="hover:text-fg">{t("marketing.footer.terms")}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
