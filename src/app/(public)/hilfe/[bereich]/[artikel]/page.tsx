import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { HelpCrumbs, HelpShot, HelpSteps, HelpTips } from "@/components/help/help-parts";
import { areaText, articlesOf, articleText, findArticle, groupTitle, isHelpArea, shotSrc } from "@/content/help";
import { canSeeHelpArea } from "@/server/help";
import { JsonLd } from "@/components/marketing/sections";
import { ogLocale } from "@/i18n/config";
import { brand } from "@/config/brand";

export async function generateMetadata({ params }: PageProps<"/hilfe/[bereich]/[artikel]">): Promise<Metadata> {
  const { bereich, artikel } = await params;
  const meta = findArticle(bereich, artikel);
  if (!meta) return {};
  const { t, locale } = await getT();
  const text = articleText(locale, meta.slug);
  // Eindeutiger Titel mit Suchbegriff „Anleitung“; Bereich nur, solange der Titel kurz genug für Google bleibt (ca. 50 Zeichen plus Marke)
  const withArea = t("site.help.articleMetaTitle", { title: text.title, area: t(`site.help.areaShort.${meta.area}` as MessageKey) });
  const short = t("site.help.articleMetaTitleShort", { title: text.title });
  const title = withArea.length <= 50 ? withArea : short.length <= 50 ? short : text.title;
  // Sehr kurze Zusammenfassungen um den ersten Schritt ergänzen, aber nicht über ca. 145 Zeichen
  const extended = text.steps[0] ? `${text.summary} ${text.steps[0]}` : text.summary;
  const description = text.summary.length < 90 && extended.length <= 145 ? extended : text.summary;
  return {
    title, description, alternates: { canonical: `/hilfe/${bereich}/${artikel}` },
    openGraph: { title, description, url: `/hilfe/${bereich}/${artikel}`, type: "article", siteName: brand.productName, locale: ogLocale(locale) },
    robots: bereich === "admin" ? { index: false, follow: false } : undefined,
  };
}

export default async function HelpArticlePage({ params }: PageProps<"/hilfe/[bereich]/[artikel]">) {
  const { bereich, artikel } = await params;
  const meta = findArticle(bereich, artikel);
  if (!meta || !isHelpArea(bereich) || !(await canSeeHelpArea(bereich))) notFound();
  const { t, locale } = await getT();
  const area = areaText(locale, bereich);
  const text = articleText(locale, meta.slug);
  const list = articlesOf(bereich);
  const idx = list.findIndex((a) => a.slug === meta.slug);
  const prev = list[idx - 1], next = list[idx + 1];
  const siblings = list.filter((a) => a.group === meta.group && a.slug !== meta.slug);
  const src = shotSrc(locale, meta);
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:pt-12">
      {bereich !== "admin" && <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "TechArticle", headline: text.title, description: text.summary, inLanguage: locale, url: `${site}/hilfe/${bereich}/${meta.slug}`,
            ...(src ? { image: `${site}${src}` } : {}), publisher: { "@type": "Organization", name: brand.company, url: site } },
          { "@type": "BreadcrumbList", itemListElement: [
            { "@type": "ListItem", position: 1, name: t("site.help.title"), item: `${site}/hilfe` },
            { "@type": "ListItem", position: 2, name: area.title, item: `${site}/hilfe/${bereich}` },
            { "@type": "ListItem", position: 3, name: text.title, item: `${site}/hilfe/${bereich}/${meta.slug}` },
          ] },
        ],
      }} />}
      <HelpCrumbs label={t("site.help.breadcrumb")} items={[{ href: "/hilfe", label: t("site.help.title") }, { href: `/hilfe/${bereich}`, label: area.title }, { label: text.title }]} />
      <div className={src && meta.shot?.device === "desktop" ? "space-y-8" : "grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]"}>
        <article className="min-w-0 max-w-3xl">
          <p className="text-sm font-medium uppercase tracking-wider text-gold">{groupTitle(locale, meta.group)}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{text.title}</h1>
          <p className="mt-3 text-lg text-fg-2">{text.summary} {t("site.help.articleLead", { area: t(`site.help.areaShort.${meta.area}` as MessageKey), count: text.steps.length })}</p>
          {src && meta.shot?.device === "desktop" && <div className="mt-6"><HelpShot src={src} alt={t("site.help.screenshotAlt", { title: text.title })} device="desktop" priority /></div>}
          <h2 className="mb-4 mt-8 text-lg font-semibold">{t("site.help.stepsTitle")}</h2>
          <HelpSteps steps={text.steps} />
          {text.tips?.length ? <div className="mt-8"><HelpTips title={t("site.help.tipsTitle")} tips={text.tips} /></div> : null}
        </article>
        {src && meta.shot?.device === "mobile" && (
          <div className="lg:pt-10"><HelpShot src={src} alt={t("site.help.screenshotAlt", { title: text.title })} device="mobile" priority /></div>
        )}
      </div>

      <nav className="mt-12 grid gap-3 border-t border-line pt-6 sm:grid-cols-2" aria-label={t("site.help.contents")}>
        {prev ? (
          <Link href={`/hilfe/${bereich}/${prev.slug}`} className="rounded-xl border border-line bg-surface p-4 hover:border-gold">
            <span className="flex items-center gap-1 text-xs text-fg-3"><ArrowLeft className="size-3.5" aria-hidden /> {t("site.help.previous")}</span>
            <span className="mt-1 block font-medium">{articleText(locale, prev.slug).title}</span>
          </Link>
        ) : <span />}
        {next && (
          <Link href={`/hilfe/${bereich}/${next.slug}`} className="rounded-xl border border-line bg-surface p-4 text-right hover:border-gold">
            <span className="flex items-center justify-end gap-1 text-xs text-fg-3">{t("site.help.next")} <ArrowRight className="size-3.5" aria-hidden /></span>
            <span className="mt-1 block font-medium">{articleText(locale, next.slug).title}</span>
          </Link>
        )}
      </nav>
      {siblings.length > 0 && (
        <section className="mt-10" aria-labelledby="more">
          <h2 id="more" className="mb-3 text-sm font-medium uppercase tracking-wider text-fg-3">{t("site.help.moreInGroup", { group: groupTitle(locale, meta.group) })}</h2>
          <ul className="flex flex-wrap gap-2">
            {siblings.map((s) => (
              <li key={s.slug}><Link href={`/hilfe/${bereich}/${s.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:border-gold">{articleText(locale, s.slug).title}</Link></li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-10"><Link href={`/hilfe/${bereich}`} className="text-sm text-gold underline underline-offset-2">{t("site.help.backTo", { area: area.title })}</Link></p>
    </div>
  );
}
