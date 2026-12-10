import { CalendarCheck, Dumbbell, LineChart, Lock, Salad, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

const FEATURES = [
  { key: "clients", Icon: Users },
  { key: "training", Icon: Dumbbell },
  { key: "checkins", Icon: CalendarCheck },
  { key: "progress", Icon: LineChart },
  { key: "nutrition", Icon: Salad },
  { key: "privacy", Icon: Lock },
] as const;

export default async function HomePage() {
  const { t } = await getT();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: brand.productName,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    publisher: { "@type": "Organization", name: brand.company },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:pt-24">
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.25em] text-gold">{t("marketing.audiences")}</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{t("marketing.heroTitle")}</h1>
        <p className="mt-5 max-w-2xl text-lg text-fg-2">{t("marketing.heroSubtitle")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/registrieren" size="lg">{t("marketing.ctaPrimary")}</ButtonLink>
          <ButtonLink href="#funktionen" size="lg" variant="secondary">{t("marketing.ctaSecondary")}</ButtonLink>
        </div>
        <Alert tone="info" className="mt-10 max-w-2xl">{t("marketing.statusNote")}</Alert>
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
        </div>
      </section>
    </>
  );
}
