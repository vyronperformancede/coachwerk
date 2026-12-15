import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getT } from "@/i18n/server";
import { JsonLd, PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { guides, guideText, readingMinutes } from "@/content/ratgeber";
import { brand } from "@/config/brand";

export const generateMetadata = () => siteMetadata("guides", "/ratgeber");

export default async function GuidesPage() {
  const { t, locale } = await getT();
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");
  const items = guides.map((g) => ({ ...g, text: guideText(locale, g.slug) }));
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "CollectionPage", name: t("site.guide.title"), url: `${site}/ratgeber`, inLanguage: locale,
        hasPart: items.map((g) => ({ "@type": "Article", headline: g.text.title, url: `${site}/ratgeber/${g.slug}` })),
      }} />
      <PageIntro title={t("site.guide.heading")} intro={t("site.guide.intro")} />
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-16 md:grid-cols-2">
        {items.map((g) => (
          // Ganze Karte klickbar, Linktext ist aber nur der Titel (aussagekräftiger Linktext für Google)
          <div key={g.slug} data-guide={g.slug}
            className="group relative flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-6 transition-colors hover:border-gold focus-within:border-gold">
            <span className="text-xs text-fg-3">{t("site.guide.readingTime", { count: readingMinutes(g.text) })}</span>
            <h2 className="mt-2 text-lg font-semibold">
              <Link href={`/ratgeber/${g.slug}`} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none">{g.text.title}</Link>
            </h2>
            <p className="mt-2 flex-1 text-sm text-fg-2">{g.text.description}</p>
            <span aria-hidden className="mt-4 flex items-center gap-1 text-sm font-medium text-gold">{t("site.guide.readMore")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
          </div>
        ))}
      </section>
    </>
  );
}
