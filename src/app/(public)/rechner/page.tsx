import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { JsonLd } from "@/components/marketing/sections";
import { CalculatorCards, CalculatorCta, calculatorKeys, calculatorPaths } from "@/components/calculators/calculator-page";
import { pageMetadataFrom } from "@/lib/site-meta";

export const generateMetadata = () => pageMetadataFrom("calculators.meta.hub", "/rechner");

export default async function CalculatorsHubPage() {
  const { t } = await getT();
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "ItemList", name: t("calculators.hub.title"),
        itemListElement: calculatorKeys.map((k, i) => ({ "@type": "ListItem", position: i + 1, name: t(`calculators.cards.${k}.title`), url: `${base}${calculatorPaths[k]}` })),
      }} />
      <section className="mx-auto max-w-6xl px-4 pb-8 pt-12 sm:pt-16">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.25em] text-gold">{t("calculators.overline")}</p>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{t("calculators.hub.title")}</h1>
        <p className="mt-4 max-w-2xl text-lg text-fg-2">{t("calculators.hub.intro")}</p>
      </section>
      <section className="mx-auto max-w-6xl px-4">
        <CalculatorCards headingLevel="h2" />
        <p className="mt-6 text-sm text-fg-3">{t("calculators.privacy")} {t("calculators.disclaimer")}</p>
      </section>
      <div className="pb-14"><CalculatorCta /></div>
    </>
  );
}
