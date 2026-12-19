import Link from "next/link";
import { CalculatorCards } from "@/components/calculators/calculator-page";
import { guideText, type GuideSlug } from "@/content/ratgeber";

/** Ratgeber-Auswahl auf der Startseite (interne Links für Google und Besucher) */
const HOME_GUIDES: GuideSlug[] = ["fitness-coaching-plattform", "kunden-gewinnen-online-coaching", "trainingsplan-erstellen"];
import { AudioLines, Zap, ListTodo, ShieldAlert, Palmtree, ChefHat, ArrowRight, CalendarHeart, HeartPulse, ScanText, Footprints, Repeat, ScanEye, CalendarCheck, Camera, Check, Clapperboard, Dumbbell, FileSpreadsheet, HeartHandshake, LibraryBig, LineChart, Lock, Megaphone, Mic, Salad, ShoppingBasket, ShoppingCart, Timer, Trophy, Users, CircleHelp, Radar, Palette, Sparkles, GalleryHorizontalEnd, ListChecks, TrendingUp, CalendarClock, Lightbulb, FileSignature, Smartphone } from "lucide-react";
import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { LogoFull } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { CtaBand, JsonLd } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { getSiteVisitor } from "@/server/site-visitor";
import { createClient } from "@/lib/supabase/server";
import { loadConsumerPlans } from "@/server/billing";
import { pricesVisible } from "@/server/plan-prices";
import { intlTag } from "@/i18n/config";
import { activeReferral, ReferralNotice } from "@/components/growth/referral-notice";
import { FeatureVideo } from "@/components/marketing/feature-video";
import { FEATURE_VIDEOS } from "@/content/feature-videos";
import { SELF_FEATURES, withCycleFeature } from "@/components/marketing/self-features";
import { chatReplyAdvertised, cycleModuleEnabled, voiceCheckinAdvertised } from "@/server/billing";
import { loadMarketplaceOpen } from "@/server/marketplace";
import { loadActiveAb } from "@/server/admin-growth";
import { pickVariant } from "@/lib/admin-growth/ab-test";
import { AbZone } from "@/components/admin-growth/ab-zone";
import { AppStoreLink } from "@/components/marketing/app-store-link";
import { isNativeAppRequest } from "@/server/native-app";

export const generateMetadata = () => siteMetadata("home", "/");

const FEATURES = [
  { key: "clients", Icon: Users },
  { key: "training", Icon: Dumbbell },
  { key: "templates", Icon: LibraryBig },
  { key: "aiPlan", Icon: Sparkles },
  { key: "exerciseVideos", Icon: Clapperboard },
  { key: "running", Icon: Footprints },
  { key: "circuits", Icon: Repeat },
  { key: "formCheck", Icon: ScanEye },
  { key: "recovery", Icon: HeartPulse },
  { key: "checkins", Icon: CalendarCheck },
  { key: "voiceCheckin", Icon: AudioLines },
  { key: "progress", Icon: LineChart },
  { key: "nutrition", Icon: Salad },
  { key: "mealPhotos", Icon: Camera },
  { key: "menuScan", Icon: ScanText },
  { key: "fridge", Icon: ChefHat },
  { key: "nutritionGoals", Icon: Timer },
  { key: "cycleSync", Icon: CalendarHeart },
  { key: "shopping", Icon: ShoppingBasket },
  { key: "booking", Icon: ShoppingCart },
  { key: "leadQuiz", Icon: ListChecks },
  { key: "invoiceExport", Icon: FileSpreadsheet },
  { key: "dictation", Icon: Mic },
  { key: "privacy", Icon: Lock },
  { key: "communication", Icon: Megaphone },
  { key: "challenges", Icon: Trophy },
  { key: "loyalty", Icon: HeartHandshake },
  { key: "weekRecap", Icon: Clapperboard },
  { key: "socialPost", Icon: GalleryHorizontalEnd },
  { key: "churnRadar", Icon: Radar },
  { key: "coachInsights", Icon: Lightbulb },
  { key: "goalContract", Icon: FileSignature },
  { key: "coachDay", Icon: ListTodo },
  { key: "coachPlans", Icon: ShieldAlert },
  { key: "coachSpeed", Icon: Zap },
  { key: "coachFeedback", Icon: HeartPulse },
  { key: "siteGrowth", Icon: HeartHandshake },
  { key: "iosApp", Icon: Smartphone },
  { key: "chatReply", Icon: Sparkles },
  { key: "appBranding", Icon: Palette },
  { key: "substitution", Icon: Palmtree },
  { key: "revenue", Icon: TrendingUp },
  { key: "forecast", Icon: CalendarClock },
  { key: "menu", Icon: CircleHelp },
] as const;

const AUDIENCES = [
  { key: "onlineCoaches", href: "/fuer-online-coaches" },
  { key: "personalTrainers", href: "/fuer-personal-trainer" },
  { key: "nutritionCoaches", href: "/fuer-ernaehrungscoaches" },
] as const;

/**
 * Startseite. Der Funktionsbereich hat – wie die Preisseite – zwei Wege (`?fuer=coach` / `?fuer=selbst`), sichtbar
 * nur, solange die Selbst-Tracker-Registrierung freigeschaltet ist.
 */
/** Zufällige Variante je Aufruf (außerhalb des Renderns, damit die Seite rein bleibt). */
const randomVariant = () => pickVariant(Math.random());

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const [{ t, locale }, visitor, supabase, sp] = await Promise.all([getT(), getSiteVisitor(), createClient(), searchParams]);
  // Zwei Registrierungswege erst, wenn die Selbst-Tracker-Registrierung freigeschaltet ist
  const selfTracking = (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  const [cycleOn, chatOn, voiceOn, inApp] = await Promise.all([cycleModuleEnabled(), chatReplyAdvertised(), voiceCheckinAdvertised(), isNativeAppRequest()]);
  const coachFeatures = withCycleFeature(FEATURES, cycleOn).filter((f) => (chatOn || f.key !== "chatReply") && (voiceOn || f.key !== "voiceCheckin"));
  const [fromPrice, finderOpen] = selfTracking ? await Promise.all([lowestConsumerPrice(locale), loadMarketplaceOpen()]) : [null, false];
  const fuer = typeof sp.fuer === "string" ? sp.fuer : null;
  const path: "coach" | "selbst" = selfTracking && (fuer === "selbst" || (fuer !== "coach" && visitor.personal)) ? "selbst" : "coach";
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl;
  const referral = visitor.member ? null : await activeReferral();
  // A/B-Test der Überschrift (nur für Besucher ohne Konto): Variante zufällig je Aufruf, ohne Cookie
  const ab = visitor.member ? null : await loadActiveAb();
  const abVariant = ab ? randomVariant() : null;
  const abText = ab && abVariant === "b" ? ab.variantB[locale] ?? null : null;
  const heroTitle = abText?.title || t("marketing.heroTitle");
  const heroSubtitle = abText?.subtitle || t("marketing.heroSubtitle");
  const video = (id: string, title: string) => FEATURE_VIDEOS.has(id) ? (
    <FeatureVideo src={`/videos/funktionen/${locale}/${id}.mp4`} poster={`/videos/funktionen/${locale}/${id}.webp`} title={title}
      playLabel={t("marketing.featureVideo.play")} closeLabel={t("common.close")} note={t("marketing.featureVideo.note")} />
  ) : null;
  const cta = (
    <div className="mt-8 flex flex-wrap gap-3">
      {visitor.member
        ? <ButtonLink href={visitor.home} size="lg">{t("marketing.nav.portal")}</ButtonLink>
        : selfTracking ? (
          <>
            <ButtonLink href="/registrieren?art=coach" size="lg">{t("marketing.ctaPrimary")}</ButtonLink>
            <ButtonLink href="/registrieren?art=selbst" size="lg" variant="secondary">{t("site.home.paths.startSelf")}</ButtonLink>
          </>
        ) : <ButtonLink href="/registrieren" size="lg">{t("marketing.ctaPrimary")}</ButtonLink>}
      {!selfTracking && <ButtonLink href="/funktionen" size="lg" variant="secondary">{t("marketing.ctaSecondary")}</ButtonLink>}
    </div>
  );
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", "@id": `${site}/#organization`, name: brand.company, url: site, logo: `${site}${brand.icons.png512}` },
          { "@type": "WebSite", "@id": `${site}/#website`, name: brand.productName, alternateName: brand.shortName, url: site, inLanguage: locale, publisher: { "@id": `${site}/#organization` } },
          { "@type": "SoftwareApplication", name: brand.productName, alternateName: brand.shortName, description: t("site.meta.home.description"), applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS", url: site, sameAs: [brand.appStoreUrl], inLanguage: locale, image: `${site}/opengraph-image`,
            featureList: coachFeatures.map((f) => t(`marketing.features.${f.key}.title`)), publisher: { "@id": `${site}/#organization` } },
        ],
      }} />
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1fr_auto] lg:pt-24">
        <div>
        <ReferralNotice referral={referral} className="mb-6 max-w-2xl" />
        {/* Die Zeile über dem Slogan ist Teil der Überschrift: Sie trägt die Suchbegriffe (Coaching-Software, Fitness-App) */}
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          <span className="mb-4 block text-xs font-medium uppercase leading-normal tracking-[0.25em] text-gold">{t(selfTracking ? "site.home.paths.eyebrow" : "marketing.audiences")}</span>
          {heroTitle}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-fg-2">{heroSubtitle}</p>
        {ab && abVariant ? <AbZone experiment={ab.key} variant={abVariant}>{cta}</AbZone> : cta}
        {!inApp && <AppStoreLink badge={t("marketing.appStore.badge")} note={t("marketing.appStore.note")} className="mt-4" />}
        <Alert tone="info" className="mt-10 max-w-2xl">{t("marketing.statusNote")}</Alert>
        </div>
        <div className="order-first flex flex-col items-center lg:order-none">
          <LogoFull width={340} priority className="w-56 sm:w-72 lg:w-[340px]" />
          <p className="mt-2 text-center text-[11px] font-medium uppercase tracking-[0.3em] text-gold sm:text-xs">{brand.claim}</p>
          <p className="mt-1 text-center text-xs tracking-wider text-fg-3">{brand.tagline}</p>
        </div>
      </section>
      {selfTracking && (
        <section id="wege" className="border-t border-line py-16" data-testid="signup-paths">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-semibold tracking-tight">{t("site.home.paths.title")}</h2>
            <p className="mt-2 text-fg-2">{t("site.home.paths.subtitle")}</p>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {(["self", "coach"] as const).map((k) => (
                <div key={k} className={`flex flex-col rounded-[var(--radius-card)] border bg-surface p-6 ${k === "coach" ? "border-gold/50" : "border-line"}`}>
                  {k === "self" ? <Dumbbell className="size-6 text-gold" aria-hidden /> : <Users className="size-6 text-gold" aria-hidden />}
                  <h3 className="mt-3 text-lg font-semibold">{t(`site.home.paths.${k}.title`)}</h3>
                  <p className="mt-1 text-sm text-fg-2">{t(`site.home.paths.${k}.text`)}</p>
                  <ul className="mt-4 space-y-2 text-sm">
                    {(["p1", "p2", "p3"] as const).map((pt) => (
                      <li key={pt} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t(k === "self" && pt === "p3" && !finderOpen ? "site.home.paths.self.p3Soon" : `site.home.paths.${k}.${pt}`)}</li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm text-fg-2">{t(`site.home.paths.${k}.trial`)}</p>
                  {k === "self" && fromPrice && <p className="mt-1 text-sm font-medium">{t("site.home.paths.self.from", { price: fromPrice })}</p>}
                  <div className="mt-auto flex flex-wrap gap-3 pt-6">
                    <ButtonLink href={k === "self" ? "/registrieren?art=selbst" : "/registrieren?art=coach"} variant={k === "coach" ? "primary" : "secondary"}>{t(`site.home.paths.${k}.cta`)}</ButtonLink>
                    <ButtonLink href={k === "self" ? "/preise?fuer=selbst" : "/preise?fuer=coach"} variant="secondary">{t(`site.home.paths.${k}.prices`)}</ButtonLink>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      <section id="funktionen" className="scroll-mt-20 border-t border-line bg-bg-2 py-16" data-testid="home-features" data-path={path}>
        <div className="mx-auto max-w-6xl px-4">
          {selfTracking && (
            <nav aria-label={t("marketing.featuresPaths.label")} className="mb-8 inline-flex rounded-full border border-line bg-surface p-1" data-testid="features-paths">
              {(["coach", "selbst"] as const).map((k) => (
                <Link key={k} href={`/?fuer=${k}#funktionen`} scroll={false} aria-current={path === k ? "page" : undefined}
                  className={cn("rounded-full px-4 py-2 text-sm font-medium transition-colors sm:px-6",
                    path === k ? "bg-gold text-on-gold" : "text-fg-2 hover:text-fg")}>
                  {t(`marketing.featuresPaths.${k}`)}
                </Link>
              ))}
            </nav>
          )}
          {path === "selbst" ? (
            <>
              <h2 className="text-2xl font-semibold tracking-tight">{t("marketing.featuresTitleSelf")}</h2>
              <p className="mt-2 max-w-2xl text-fg-2">{t("marketing.featuresIntroSelf")}</p>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {withCycleFeature(SELF_FEATURES, cycleOn).map(({ key, Icon, from }) => (
                  <div key={key} className="rounded-[var(--radius-card)] border border-line bg-surface p-5" data-feature={key}>
                    {video(`self-${key}`, t(`marketing.featuresSelf.${key}.title`))}
                    <div className="flex items-start justify-between gap-2">
                      <Icon className="size-5 text-gold" aria-hidden />
                      <Badge tone={from === "basic" ? "neutral" : "gold"}>{t(key === "coachFinder" && !finderOpen ? "marketing.featuresFrom.soon" : `marketing.featuresFrom.${from}`)}</Badge>
                    </div>
                    <h3 className="mt-3 font-semibold">{t(`marketing.featuresSelf.${key}.title`)}</h3>
                    <p className="mt-1 text-sm text-fg-2">{t(`marketing.featuresSelf.${key}.text`)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                {!visitor.member && <ButtonLink href="/registrieren?art=selbst">{t("site.home.paths.self.cta")}</ButtonLink>}
                <Link href="/preise?fuer=selbst" className="inline-flex items-center gap-1 text-sm text-gold underline underline-offset-2">{t("marketing.featuresComparePlans")} <ArrowRight className="size-4" aria-hidden /></Link>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-semibold tracking-tight">{t("marketing.featuresTitle")}</h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {coachFeatures.map(({ key, Icon }) => (
                  <div key={key} className="rounded-[var(--radius-card)] border border-line bg-surface p-5" data-feature={key}>
                    {video(`coach-${key}`, t(`marketing.features.${key}.title`))}
                    <Icon className="size-5 text-gold" aria-hidden />
                    <h3 className="mt-3 font-semibold">{t(`marketing.features.${key}.title`)}</h3>
                    <p className="mt-1 text-sm text-fg-2">{t(`marketing.features.${key}.text`)}</p>
                  </div>
                ))}
              </div>
              <Link href="/funktionen" className="mt-6 inline-flex items-center gap-1 text-sm text-gold underline underline-offset-2">{t("site.home.allFeatures")} <ArrowRight className="size-4" aria-hidden /></Link>
            </>
          )}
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
      <section className="border-t border-line py-16" data-testid="home-calculators">
        <div className="mx-auto max-w-6xl px-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.25em] text-gold">{t("calculators.overline")}</p>
          <h2 className="text-2xl font-semibold tracking-tight">{t("calculators.hub.title")}</h2>
          <p className="mt-2 max-w-2xl text-fg-2">{t("calculators.hub.intro")}</p>
          <div className="mt-8"><CalculatorCards /></div>
        </div>
      </section>
      <section className="border-t border-line py-16" data-testid="home-guides">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-semibold tracking-tight">{t("site.home.guidesTitle")}</h2>
          <p className="mt-2 max-w-2xl text-fg-2">{t("site.home.guidesText")}</p>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {HOME_GUIDES.map((slug) => {
              const g = guideText(locale, slug);
              return (
                <li key={slug} className="relative rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-gold/50">
                  <h3 className="font-semibold"><Link href={`/ratgeber/${slug}`} className="after:absolute after:inset-0">{g.title}</Link></h3>
                  <p className="mt-2 text-sm text-fg-2">{g.description}</p>
                </li>
              );
            })}
          </ul>
          <Link href="/ratgeber" className="mt-6 inline-flex items-center gap-1 text-sm text-gold underline underline-offset-2">{t("site.home.allGuides")} <ArrowRight className="size-4" aria-hidden /></Link>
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

/** Günstigster freigegebener Monatspreis der Nutzer-Abos (nur wenn Preise veröffentlicht sind). */
async function lowestConsumerPrice(locale: string): Promise<string | null> {
  if (!(await pricesVisible())) return null;
  const rows = (await loadConsumerPlans()).flatMap((p) => p.plan_prices)
    .filter((r) => r.interval === "month" && r.is_active && r.amount_cents != null && r.stripe_price_id);
  if (rows.length === 0) return null;
  const min = rows.reduce((a, b) => (b.amount_cents! < a.amount_cents! ? b : a));
  return new Intl.NumberFormat(intlTag(locale), { style: "currency", currency: min.currency }).format(min.amount_cents! / 100);
}
