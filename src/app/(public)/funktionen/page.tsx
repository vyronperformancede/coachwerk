import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, ClipboardCheck, Dumbbell, LineChart, Lock, MessageCircle, Salad, Timer, UserRound, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { FeatureVideo } from "@/components/marketing/feature-video";
import { FEATURE_GROUP_VIDEOS, featureVideoTitleKey } from "@/content/feature-videos";
import type { MessageKey } from "@/i18n/translate";
import { Alert } from "@/components/ui/feedback";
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
 * Funktionsübersicht. Neue, fertige Funktionen hier und auf der Startseite nachziehen (siehe CONTRIBUTING.md,
 * „Neue Funktion: öffentliche Seiten“). Der Bereich für Selbst-Tracker erscheint nur, wenn deren Registrierung offen ist.
 */
export default async function FeaturesPage() {
  const [{ t, locale }, supabase, finderOpen] = await Promise.all([getT(), createClient(), loadMarketplaceOpen()]);
  const selfTracking = (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  // Kurzvideos je Bereich, direkt unter der Überschrift: am Smartphone zwei kleine Kacheln nebeneinander, das Video öffnet im Hochformat
  const videos = (group: string, wide = false) => {
    const ids = (FEATURE_GROUP_VIDEOS[group] ?? []).filter((id) => selfTracking || id !== "self-coachFinder");
    if (ids.length === 0) return null;
    return (
      <div className="mt-3" data-testid="features-videos">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">{t("marketing.featureVideo.videos")}</p>
        <div className={wide ? "grid grid-cols-2 items-start gap-3 sm:grid-cols-3 lg:grid-cols-4" : "grid grid-cols-2 items-start gap-3 sm:grid-cols-3"}>
          {ids.map((id) => (
            <FeatureVideo key={id} compact src={`/videos/funktionen/${locale}/${id}.mp4`} poster={`/videos/funktionen/${locale}/${id}.webp`}
              title={t(featureVideoTitleKey(id) as MessageKey)} playLabel={t("marketing.featureVideo.play")} closeLabel={t("common.close")} note={t("marketing.featureVideo.note")} />
          ))}
        </div>
      </div>
    );
  };
  return (
    <>
      <PageIntro title={t("site.features.heading")} intro={t("site.features.intro")} />
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className="grid gap-4 md:grid-cols-2">
          {GROUPS.map(([key, Icon]) => (
            <div key={key} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="size-5 text-gold" aria-hidden />{t(`site.features.groups.${key}.title` as MessageKey)}</h2>
              {videos(key)}
              <CheckList items={t(`site.features.groups.${key}.items` as MessageKey)} className="mt-4 space-y-2" />
            </div>
          ))}
          {selfTracking && (
            <div className="rounded-[var(--radius-card)] border border-gold/50 bg-surface p-5 md:col-span-2" data-testid="features-self">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><UserRound className="size-5 text-gold" aria-hidden />{t("site.features.groups.selfTracking.title")}</h2>
              {videos("selfTracking", true)}
              <CheckList items={`${t("site.features.groups.selfTracking.items")}|${t(finderOpen ? "site.features.groups.selfTracking.finder" : "site.features.groups.selfTracking.finderSoon")}`} className="mt-4 space-y-2" />
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link href="/preise?fuer=selbst" className="inline-flex items-center gap-1 text-gold underline underline-offset-2">{t("marketing.featuresComparePlans")} <ArrowRight className="size-4" aria-hidden /></Link>
                <Link href="/rechner" className="inline-flex items-center gap-1 text-gold underline underline-offset-2">{t("calculators.navLabel")} <ArrowRight className="size-4" aria-hidden /></Link>
              </div>
            </div>
          )}
        </div>
        <Alert tone="info" className="mt-6">{t("site.features.inProgress")}</Alert>
      </section>
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
