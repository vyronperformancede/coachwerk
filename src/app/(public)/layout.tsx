import Link from "next/link";
import { Menu } from "lucide-react";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/brand/logo";
import { brand } from "@/config/brand";
import { ButtonLink } from "@/components/ui/button";
import { getSiteVisitor } from "@/server/site-visitor";
import { PromoBanner } from "@/components/billing/promo-banner";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [{ t }, visitor] = await Promise.all([getT(), getSiteVisitor()]);
  const main = [
    { href: "/funktionen", label: t("site.nav.features") },
    { href: "/preise", label: t("site.nav.pricing") },
    { href: "/faq", label: t("site.nav.faq") },
    { href: "/hilfe", label: t("site.nav.help") },
  ];
  const footer = [
    { title: t("site.nav.product"), links: [...main, { href: "/neuerungen", label: t("site.nav.changelog") }, { href: "/status", label: t("site.nav.status") }] },
    { title: t("site.nav.audiences"), links: [
      { href: "/fuer-online-coaches", label: t("site.audiences.onlineCoaches.title") },
      { href: "/fuer-personal-trainer", label: t("site.audiences.personalTrainers.title") },
      { href: "/fuer-ernaehrungscoaches", label: t("site.audiences.nutritionCoaches.title") },
    ] },
    { title: t("site.nav.company"), links: [{ href: "/ueber-uns", label: t("site.nav.about") }, { href: "/kontakt", label: t("site.nav.contact") }] },
    { title: t("marketing.footer.legal"), links: [
      { href: "/impressum", label: t("marketing.footer.imprint") }, { href: "/datenschutz", label: t("marketing.footer.privacy") },
      { href: "/agb", label: t("marketing.footer.terms") }, { href: "/nutzungsbedingungen", label: t("marketing.footer.consumerTerms") }, { href: "/avv", label: t("marketing.footer.dpa") }, { href: "/widerruf", label: t("site.nav.withdrawal") }, { href: "/kuendigung", label: t("site.nav.cancel") },
    ] },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Link href="/" className="shrink-0"><span className="sm:hidden"><Logo compact /></span><span className="hidden sm:inline-flex"><Logo /></span></Link>
          <nav className="flex items-center gap-1" aria-label={t("site.nav.main")}>
            {main.map((l) => <Link key={l.href} href={l.href} className="hidden px-3 py-2 text-sm text-fg-2 hover:text-fg md:block">{l.label}</Link>)}
            {/* Angemeldete Coaches und Kunden sehen statt Anmeldung/Testphase den Weg zurück ins Portal */}
            {visitor.member ? (
              <ButtonLink href={visitor.home} size="sm">{t("marketing.nav.portal")}</ButtonLink>
            ) : (
              <>
                <Link href="/login" className="px-3 py-2 text-sm text-fg-2 hover:text-fg">{t("marketing.nav.login")}</Link>
                <span className="hidden sm:inline-flex"><ButtonLink href="/registrieren" size="sm">{t("marketing.nav.start")}</ButtonLink></span>
              </>
            )}
            <details className="relative md:hidden">
              <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-fg-2 hover:text-fg" aria-label={t("site.nav.menu")}>
                <Menu className="size-5" aria-hidden />
              </summary>
              <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-surface p-2 shadow-lg">
                {main.map((l) => <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-3 text-sm text-fg-2 hover:bg-bg-2 hover:text-fg">{l.label}</Link>)}
                {!visitor.member && <Link href="/registrieren" className="block rounded-lg px-3 py-3 text-sm font-medium text-gold hover:bg-bg-2">{t("marketing.nav.start")}</Link>}
              </div>
            </details>
          </nav>
        </div>
      </header>
      <PromoBanner />
      <div className="flex-1">{children}</div>
      <footer className="border-t border-line bg-bg-2">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-fg-2 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Logo />
            <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.25em] text-gold">{brand.claim}</p>
            <p className="mt-2 text-xs text-fg-3">{t("marketing.footer.rights", { year: new Date().getFullYear() })}</p>
          </div>
          {footer.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-3">{col.title}</p>
              <ul className="space-y-1.5">{col.links.map((l) => <li key={l.href}><Link href={l.href} className="hover:text-fg">{l.label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
      </footer>
    </div>
  );
}
