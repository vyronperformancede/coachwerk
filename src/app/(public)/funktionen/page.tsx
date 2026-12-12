import { BarChart3, Briefcase, ClipboardCheck, Dumbbell, LineChart, Lock, MessageCircle, Salad, Timer, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { Alert } from "@/components/ui/feedback";
import { CheckList, CtaBand, PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { FeatureVideo } from "@/components/marketing/feature-video";

export const generateMetadata = () => siteMetadata("features", "/funktionen");

const GROUPS = [
  ["clients", Users], ["training", Dumbbell], ["tracker", Timer], ["nutrition", Salad], ["checkins", ClipboardCheck],
  ["progress", LineChart], ["communication", MessageCircle], ["business", Briefcase], ["team", BarChart3], ["privacy", Lock],
] as const;

export default async function FeaturesPage() {
  const { t, locale } = await getT();
  return (
    <>
      <PageIntro title={t("site.features.title")} intro={t("site.features.intro")} />
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className="grid gap-4 md:grid-cols-2">
          {GROUPS.map(([key, Icon]) => (
            <div key={key} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              {key === "privacy" && (
                <FeatureVideo src={`/videos/funktionen/${locale}/self-passkey.mp4`} poster={`/videos/funktionen/${locale}/self-passkey.webp`}
                  title={t("marketing.featurePasskey.title")} playLabel={t("marketing.featureVideo.play")} closeLabel={t("common.close")} note={t("marketing.featureVideo.note")} />
              )}
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="size-5 text-gold" aria-hidden />{t(`site.features.groups.${key}.title` as MessageKey)}</h2>
              <CheckList items={t(`site.features.groups.${key}.items` as MessageKey)} className="mt-3 space-y-2" />
            </div>
          ))}
        </div>
        <Alert tone="info" className="mt-6">{t("site.features.inProgress")}</Alert>
      </section>
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
