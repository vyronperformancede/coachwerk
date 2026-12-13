import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Calculator, Flame, PieChart, Ruler, ShieldCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { ButtonLink } from "@/components/ui/button";
import { CheckList, JsonLd } from "@/components/marketing/sections";
import { createClient } from "@/lib/supabase/server";
import { getSiteVisitor } from "@/server/site-visitor";

export const calculatorKeys = ["calories", "macros", "bodyFat"] as const;
export type CalculatorKey = (typeof calculatorKeys)[number];

export const calculatorPaths: Record<CalculatorKey, string> = {
  calories: "/rechner/kalorienbedarf",
  macros: "/rechner/makros",
  bodyFat: "/rechner/koerperfett",
};
export const calculatorIcons = { calories: Flame, macros: PieChart, bodyFat: Ruler } as const;

const FAQ_KEYS = ["q1", "q2", "q3"] as const;
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");

/** Rahmen einer Rechner-Seite: Einleitung, Rechner, Hinweise, Methode, FAQ, Testphase-Aufruf und weitere Rechner. */
export async function CalculatorPage({ calc, children, extra }: { calc: CalculatorKey; children: ReactNode; extra?: ReactNode }) {
  const { t } = await getT();
  const p = `calculators.${calc}` as const;
  const faq = FAQ_KEYS.map((k) => ({ q: t(`${p}.faq.${k}.q` as MessageKey), a: t(`${p}.faq.${k}.a` as MessageKey) }));
  const url = `${siteUrl()}${calculatorPaths[calc]}`;
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebApplication", name: t(`${p}.title` as MessageKey), description: t(`calculators.meta.${calc}.description` as MessageKey), url,
            applicationCategory: "HealthApplication", operatingSystem: "Web", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
            provider: { "@type": "Organization", name: brand.productName, url: siteUrl() } },
          { "@type": "FAQPage", mainEntity: faq.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) },
          { "@type": "BreadcrumbList", itemListElement: [
            { "@type": "ListItem", position: 1, name: brand.productName, item: siteUrl() },
            { "@type": "ListItem", position: 2, name: t("calculators.navLabel"), item: `${siteUrl()}/rechner` },
            { "@type": "ListItem", position: 3, name: t(`${p}.title` as MessageKey), item: url },
          ] },
        ],
      }} />
      <section className="mx-auto max-w-6xl px-4 pb-6 pt-10 sm:pt-14">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-fg-3">
          <Link href="/rechner" className="hover:text-fg">{t("calculators.navLabel")}</Link>
          <span aria-hidden> / </span><span className="text-fg-2">{t(`calculators.cards.${calc}.title`)}</span>
        </nav>
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.25em] text-gold">{t("calculators.overline")}</p>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{t(`${p}.title` as MessageKey)}</h1>
        <p className="mt-4 max-w-2xl text-lg text-fg-2">{t(`${p}.intro` as MessageKey)}</p>
      </section>
      <section className="mx-auto max-w-6xl px-4">{children}</section>
      <section className="mx-auto max-w-6xl px-4 pt-6">
        <p className="flex gap-2 rounded-lg border border-line bg-bg-2 p-4 text-sm text-fg-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t("calculators.disclaimer")}</p>
      </section>
      <CalculatorCta calc={calc} />
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-2">
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{t("calculators.methodTitle")}</h2>
            <p className="mt-3 text-fg-2">{t(`${p}.method` as MessageKey)}</p>
          </div>
          {extra}
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t("calculators.faqTitle")}</h2>
          <div className="mt-3 space-y-3">
            {faq.map((i) => (
              <details key={i.q} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 open:border-gold/40">
                <summary className="cursor-pointer list-none font-medium text-fg marker:hidden">{i.q}</summary>
                <p className="mt-2 text-sm text-fg-2">{i.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <RelatedCalculators current={calc} />
    </>
  );
}

/** Messanleitung für den Körperfettrechner. */
export async function MeasureHowTo() {
  const { t } = await getT();
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{t("calculators.bodyFat.howToMeasure")}</h2>
      <CheckList className="mt-3 space-y-2" items={t("calculators.bodyFat.measureSteps")} />
    </div>
  );
}

/** Karten zu allen (bzw. den übrigen) Rechnern. */
export async function CalculatorCards({ exclude, headingLevel = "h3" }: { exclude?: CalculatorKey; headingLevel?: "h2" | "h3" }) {
  const { t } = await getT();
  const H = headingLevel;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {calculatorKeys.filter((k) => k !== exclude).map((k) => {
        const Icon = calculatorIcons[k];
        return (
          <li key={k}>
            <Link href={calculatorPaths[k]} className="group flex h-full flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-gold/60">
              <Icon className="size-6 text-gold" aria-hidden />
              <H className="mt-3 font-semibold text-fg">{t(`calculators.cards.${k}.title`)}</H>
              <p className="mt-1 flex-1 text-sm text-fg-2">{t(`calculators.cards.${k}.text`)}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm text-gold">{t("calculators.hub.open")}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function RelatedCalculators({ current }: { current: CalculatorKey }) {
  const { t } = await getT();
  return (
    <section className="border-t border-line bg-bg-2">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-5 flex items-center gap-2 text-xl font-semibold tracking-tight"><Calculator className="size-5 text-gold" aria-hidden />{t("calculators.related")}</h2>
        <CalculatorCards exclude={current} />
      </div>
    </section>
  );
}

/**
 * Aufruf zur kostenlosen Testphase. Gäste sehen den Weg als Selbst-Tracker (falls freigeschaltet) und als Coach;
 * Empfehlungs- und Gutschein-Cookies wertet die Registrierung selbst aus. Angemeldete sehen nichts.
 */
export async function CalculatorCta({ calc }: { calc?: CalculatorKey } = {}) {
  const visitor = await getSiteVisitor();
  if (visitor.member) return null;
  const { t } = await getT();
  const supabase = await createClient();
  const selfTracking = (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <div className="grid gap-4 rounded-[var(--radius-card)] border border-gold/40 bg-gradient-to-br from-gold/10 via-surface to-surface p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
        {selfTracking ? (
          <>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{t("calculators.cta.title")}</h2>
              <p className="mt-2 max-w-2xl text-fg-2">{t(calc ? (`calculators.${calc}.ctaText` as MessageKey) : "calculators.cta.text", { product: brand.productName })}</p>
              <p className="mt-2 text-xs text-fg-3">{t("calculators.cta.note")}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <ButtonLink href="/registrieren?art=selbst" size="lg">{t("calculators.cta.button")}</ButtonLink>
              <ButtonLink href="/registrieren?art=coach" variant="secondary">{t("calculators.cta.coachButton")}</ButtonLink>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{t("calculators.cta.coachTitle")}</h2>
              <p className="mt-2 max-w-2xl text-fg-2">{t("calculators.cta.coachText")}</p>
              <p className="mt-2 text-xs text-fg-3">{t("calculators.cta.note")}</p>
            </div>
            <ButtonLink href="/registrieren?art=coach" size="lg">{t("calculators.cta.button")}</ButtonLink>
          </>
        )}
      </div>
    </section>
  );
}
