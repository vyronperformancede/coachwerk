import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, ClipboardCheck, Dumbbell, LineChart, Lock, MessageCircle, Salad, Timer, UserRound, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { FeatureVideo } from "@/components/marketing/feature-video";
import { FEATURE_GROUP_VIDEOS, FEATURE_VIDEOS, featureVideoTitleKey } from "@/content/feature-videos";
import type { MessageKey } from "@/i18n/translate";
import { Alert, Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { ButtonLink } from "@/components/ui/button";
import { SELF_FEATURES, withCycleFeature, withCycleVideo } from "@/components/marketing/self-features";
import { chatReplyAdvertised, cycleModuleEnabled, voiceCheckinAdvertised } from "@/server/billing";
import { getSiteVisitor } from "@/server/site-visitor";
import { CheckList, CtaBand, PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { createClient } from "@/lib/supabase/server";
import { loadMarketplaceOpen } from "@/server/marketplace";

export const generateMetadata = () => siteMetadata("features", "/funktionen");

const GROUPS = [
  ["clients", Users], ["training", Dumbbell], ["tracker", Timer], ["nutrition", Salad], ["checkins", ClipboardCheck],
  ["progress", LineChart], ["communication", MessageCircle], ["business", Briefcase], ["team", BarChart3], ["privacy", Lock],
] as const;

/**
 * Funktionsübersicht mit zwei Wegen wie die Preisseite (`?fuer=coach` / `?fuer=selbst`); der Umschalter erscheint nur,
 * solange die Selbst-Tracker-Registrierung offen ist. Neue, fertige Funktionen hier und auf der Startseite nachziehen
 * (siehe CONTRIBUTING.md, „Neue Funktion: öffentliche Seiten“).
 */
export default async function FeaturesPage({ searchParams }: PageProps<"/funktionen">) {
  const [{ t, locale }, supabase, finderOpen, visitor, sp] = await Promise.all([getT(), createClient(), loadMarketplaceOpen(), getSiteVisitor(), searchParams]);
  const selfTracking = (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  const [cycleOn, chatOn, voiceOn] = await Promise.all([cycleModuleEnabled(), chatReplyAdvertised(), voiceCheckinAdvertised()]);
  const fuer = typeof sp.fuer === "string" ? sp.fuer : null;
  const path: "coach" | "selbst" = selfTracking && (fuer === "selbst" || (fuer !== "coach" && visitor.personal)) ? "selbst" : "coach";
  const videoProps = (id: string) => ({ src: `/videos/funktionen/${locale}/${id}.mp4`, poster: `/videos/funktionen/${locale}/${id}.webp`,
    playLabel: t("marketing.featureVideo.play"), closeLabel: t("common.close"), note: t("marketing.featureVideo.note") });
  // Kurzvideos je Bereich, direkt unter der Überschrift: am Smartphone zwei kleine Kacheln nebeneinander, das Video öffnet im Hochformat
  const videos = (group: string) => {
    const ids = withCycleVideo(FEATURE_GROUP_VIDEOS[group] ?? [], cycleOn).filter((id) => (chatOn || id !== "coach-chatReply") && (voiceOn || id !== "coach-voiceCheckin"));
    if (ids.length === 0) return null;
    return (
      <div className="mt-3" data-testid="features-videos">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">{t("marketing.featureVideo.videos")}</p>
        <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
          {ids.map((id) => (
            <FeatureVideo key={id} compact {...videoProps(id)} title={t(featureVideoTitleKey(id) as MessageKey)} />
          ))}
        </div>
      </div>
    );
  };
  return (
    <>
      <PageIntro title={t("site.features.heading")} intro={t("site.features.intro")}>
        {selfTracking && (
          <nav aria-label={t("site.features.paths.label")} className="mt-8 inline-flex rounded-full border border-line bg-surface p-1" data-testid="features-paths">
            {(["coach", "selbst"] as const).map((k) => (
              <Link key={k} href={`/funktionen?fuer=${k}`} scroll={false} aria-current={path === k ? "page" : undefined}
                className={cn("rounded-full px-4 py-2 text-sm font-medium transition-colors sm:px-6",
                  path === k ? "bg-gold text-on-gold" : "text-fg-2 hover:text-fg")}>
                {t(`site.pricing.paths.${k}`)}
              </Link>
            ))}
          </nav>
        )}
      </PageIntro>
      {path === "selbst" ? (
        <section className="mx-auto max-w-6xl px-4 pb-12" data-testid="features-self">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {withCycleFeature(SELF_FEATURES, cycleOn).map(({ key, Icon, from }) => (
              <div key={key} className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-5" data-feature={key}>
                {FEATURE_VIDEOS.has(`self-${key}`) && <FeatureVideo {...videoProps(`self-${key}`)} title={t(`marketing.featuresSelf.${key}.title`)} />}
                <div className="flex items-start justify-between gap-2">
                  <Icon className="size-5 text-gold" aria-hidden />
                  <Badge tone={from === "basic" ? "neutral" : "gold"}>{t(key === "coachFinder" && !finderOpen ? "marketing.featuresFrom.soon" : `marketing.featuresFrom.${from}`)}</Badge>
                </div>
                <h3 className="mt-3 font-semibold">{t(`marketing.featuresSelf.${key}.title`)}</h3>
                <p className="mt-1 text-sm text-fg-2">{t(`marketing.featuresSelf.${key}.text`)}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-[var(--radius-card)] border border-gold/50 bg-surface p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><UserRound className="size-5 text-gold" aria-hidden />{t("site.features.groups.selfTracking.title")}</h2>
            <CheckList items={`${t("site.features.groups.selfTracking.items")}${cycleOn ? `|${t("site.features.cycleItemSelf")}` : ""}|${t(finderOpen ? "site.features.groups.selfTracking.finder" : "site.features.groups.selfTracking.finderSoon")}`} className="mt-3 space-y-2" />
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <Link href="/preise?fuer=selbst" className="inline-flex items-center gap-1 text-gold underline underline-offset-2">{t("marketing.featuresComparePlans")} <ArrowRight className="size-4" aria-hidden /></Link>
              <Link href="/rechner" className="inline-flex items-center gap-1 text-gold underline underline-offset-2">{t("calculators.navLabel")} <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
          </div>
          {!visitor.member && <div className="mt-6"><ButtonLink href="/registrieren?art=selbst">{t("site.home.paths.self.cta")}</ButtonLink></div>}
        </section>
      ) : (
        <section className="mx-auto max-w-6xl px-4 pb-12" data-testid="features-coach">
          <div className="grid gap-4 md:grid-cols-2">
            {GROUPS.map(([key, Icon]) => (
              <div key={key} className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-5">
                <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="size-5 text-gold" aria-hidden />{t(`site.features.groups.${key}.title` as MessageKey)}</h2>
                {videos(key)}
                <CheckList items={`${t(`site.features.groups.${key}.items` as MessageKey)}${key === "training" && cycleOn ? `|${t("site.features.cycleItem")}` : ""}${key === "communication" && chatOn ? `|${t("site.features.chatReplyItem")}` : ""}${key === "checkins" && voiceOn ? `|${t("site.features.voiceCheckinItem")}` : ""}`} className="mt-4 space-y-2" />
              </div>
            ))}
          </div>
          <Alert tone="info" className="mt-6">{t("site.features.inProgress")}</Alert>
        </section>
      )}
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
