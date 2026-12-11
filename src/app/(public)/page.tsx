import Link from "next/link";
import { ArrowRight, CalendarCheck, Dumbbell, LineChart, Lock, Salad, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { LogoFull } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { CtaBand, JsonLd } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { getSiteVisitor } from "@/server/site-visitor";

export const generateMetadata = () => siteMetadata("home", "/");

const FEATURES = [
  { key: "clients", Icon: Users },
  { key: "training", Icon: Dumbbell },
  { key: "checkins", Icon: CalendarCheck },
  { key: "progress", Icon: LineChart },
  { key: "nutrition", Icon: Salad },
  { key: "privacy", Icon: Lock },
] as const;

const AUDIENCES = [
  { key: "onlineCoaches", href: "/fuer-online-coaches" },
  { key: "personalTrainers", href: "/fuer-personal-trainer" },
  { key: "nutritionCoaches", href: "/fuer-ernaehrungscoaches" },
] as const;

export default async function HomePage() {
  const [{ t }, visitor] = await Promise.all([getT(), getSiteVisitor()]);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "SoftwareApplication", name: brand.productName, applicationCategory: "BusinessApplication", operatingSystem: "Web, Android, iOS", url: site, publisher: { "@type": "Organization", name: brand.company } },
          { "@type": "Organization", name: brand.company, url: site },
        ],
      }} />
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1fr_auto] lg:pt-24">
        <div>
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.25em] text-gold">{t("marketing.audiences")}</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{t("marketing.heroTitle")}</h1>
        <p className="mt-5 max-w-2xl text-lg text-fg-2">{t("marketing.heroSubtitle")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {visitor.member
            ? <ButtonLink href={visitor.home} size="lg">{t("marketing.nav.portal")}</ButtonLink>
            : <ButtonLink href="/registrieren" size="lg">{t("marketing.ctaPrimary")}</ButtonLink>}
          <ButtonLink href="/funktionen" size="lg" variant="secondary">{t("marketing.ctaSecondary")}</ButtonLink>
        </div>
        <Alert tone="info" className="mt-10 max-w-2xl">{t("marketing.statusNote")}</Alert>
        </div>
        <div className="order-first flex flex-col items-center lg:order-none">
          <LogoFull width={340} priority className="w-56 sm:w-72 lg:w-[340px]" />
          <p className="mt-2 text-center text-[11px] font-medium uppercase tracking-[0.3em] text-gold sm:text-xs">{brand.claim}</p>
          <p className="mt-1 text-center text-xs tracking-wider text-fg-3">{brand.tagline}</p>
        </div>
      </section>
      <section id="funktionen" className="border-t border-line bg-bg-2 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-semibold tracking-tight">{t("marketing.featuresTitle")}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, Icon }) => (
              <div key={key} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
                <Icon className="size-5 text-gold" aria-hidden />
                <h3 className="mt-3 font-semibold">{t(`marketing.features.${key}.title`)}</h3>
                <p className="mt-1 text-sm text-fg-2">{t(`marketing.features.${key}.text`)}</p>
              </div>
            ))}
          </div>
          <Link href="/funktionen" className="mt-6 inline-flex items-center gap-1 text-sm text-gold underline underline-offset-2">{t("site.home.allFeatures")} <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
      </section>
      <section className="py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-semibold tracking-tight">{t("site.home.audiencesTitle")}</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map(({ key, href }) => (
              <Link key={key} href={href} className="group rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-gold/50">
                <h3 className="font-semibold">{t(`site.audiences.${key}.title`)}</h3>
                <p className="mt-2 text-sm text-fg-2">{t(`site.audiences.${key}.intro`)}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm text-gold">{t("site.home.more")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="border-t border-line bg-bg-2 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-semibold tracking-tight">{t("site.home.howTitle")}</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {(["s1", "s2", "s3"] as const).map((s, i) => (
              <li key={s} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
                <span className="flex size-8 items-center justify-center rounded-full border border-gold/50 text-sm font-semibold text-gold">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{t(`site.home.steps.${s}.title`)}</h3>
                <p className="mt-1 text-sm text-fg-2">{t(`site.home.steps.${s}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
