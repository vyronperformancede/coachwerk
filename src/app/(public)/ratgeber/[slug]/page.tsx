import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getT } from "@/i18n/server";
import { intlTag, ogLocale } from "@/i18n/config";
import { CtaBand, JsonLd } from "@/components/marketing/sections";
import { findGuide, guides, guideText, parseLinks, readingMinutes } from "@/content/ratgeber";
import { brand } from "@/config/brand";

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/ratgeber/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const meta = findGuide(slug);
  if (!meta) return {};
  const { locale } = await getT();
  const text = guideText(locale, meta.slug);
  const path = `/ratgeber/${meta.slug}`;
  return {
    title: text.metaTitle, description: text.description, alternates: { canonical: path },
    openGraph: { title: text.title, description: text.description, url: path, type: "article", siteName: brand.productName, locale: ogLocale(locale),
      publishedTime: meta.published, modifiedTime: meta.updated },
    twitter: { card: "summary_large_image", title: text.title, description: text.description },
  };
}

/** Absatz mit internen Links (`[Text](/pfad)`). */
function Rich({ text }: { text: string }) {
  return <>{parseLinks(text).map((p, i) => p.href
    ? <Link key={i} href={p.href} className="text-gold underline underline-offset-2 hover:text-fg">{p.text}</Link>
    : <span key={i}>{p.text}</span>)}</>;
}

const plain = (s: string) => parseLinks(s).map((p) => p.text).join("");

export default async function GuidePage({ params }: PageProps<"/ratgeber/[slug]">) {
  const { slug } = await params;
  const meta = findGuide(slug);
  if (!meta) notFound();
  const { t, locale } = await getT();
  const text = guideText(locale, meta.slug);
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? brand.defaultUrl).replace(/\/$/, "");
  const url = `${site}/ratgeber/${meta.slug}`;
  const updated = new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "long" }).format(new Date(meta.updated));
  const more = guides.filter((g) => g.slug !== meta.slug);
  const anchor = (i: number) => `abschnitt-${i + 1}`;
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Article", headline: text.title, description: text.description, inLanguage: locale, url, mainEntityOfPage: url,
            datePublished: meta.published, dateModified: meta.updated, image: `${site}/opengraph-image`,
            author: { "@type": "Organization", name: brand.company, url: site },
            publisher: { "@type": "Organization", name: brand.company, url: site, logo: { "@type": "ImageObject", url: `${site}${brand.icons.png512}` } } },
          { "@type": "FAQPage", mainEntity: text.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: plain(f.a) } })) },
          { "@type": "BreadcrumbList", itemListElement: [
            { "@type": "ListItem", position: 1, name: brand.productName, item: site },
            { "@type": "ListItem", position: 2, name: t("site.guide.title"), item: `${site}/ratgeber` },
            { "@type": "ListItem", position: 3, name: text.title, item: url },
          ] },
        ],
      }} />
      <article className="mx-auto max-w-3xl px-4 pb-12 pt-10 sm:pt-14">
        <nav aria-label={t("site.guide.breadcrumb")} className="mb-4 text-sm text-fg-3">
          <Link href="/ratgeber" className="hover:text-fg">{t("site.guide.title")}</Link>
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{text.title}</h1>
        <p className="mt-3 text-sm text-fg-3">
          {t("site.guide.readingTime", { count: readingMinutes(text) })} · <time dateTime={meta.updated}>{t("site.guide.updated", { date: updated })}</time>
        </p>
        <p className="mt-6 text-lg text-fg-2"><Rich text={text.intro} /></p>

        <nav aria-labelledby="guide-contents" className="mt-8 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 id="guide-contents" className="text-sm font-medium uppercase tracking-wider text-fg-3">{t("site.guide.contents")}</h2>
          <ol className="mt-3 space-y-1.5 text-sm">
            {text.sections.map((s, i) => <li key={i}><a href={`#${anchor(i)}`} className="text-fg-2 hover:text-gold">{s.heading}</a></li>)}
          </ol>
        </nav>

        {text.sections.map((s, i) => (
          <section key={i} id={anchor(i)} className="mt-10 scroll-mt-24">
            <h2 className="text-2xl font-semibold tracking-tight">{s.heading}</h2>
            {s.paragraphs.map((p, j) => <p key={j} className="mt-3 leading-relaxed text-fg-2"><Rich text={p} /></p>)}
            {s.list && (
              <ul className="mt-3 list-disc space-y-1.5 pl-6 text-fg-2 marker:text-gold">
                {s.list.map((li, j) => <li key={j}><Rich text={li} /></li>)}
              </ul>
            )}
          </section>
        ))}

        <section className="mt-12" aria-labelledby="guide-faq">
          <h2 id="guide-faq" className="text-2xl font-semibold tracking-tight">{t("site.guide.faqTitle")}</h2>
          <div className="mt-4 space-y-3">
            {text.faq.map((f) => (
              <details key={f.q} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 open:border-gold/40">
                <summary className="cursor-pointer list-none font-medium text-fg marker:hidden">{f.q}</summary>
                <p className="mt-2 text-sm text-fg-2"><Rich text={f.a} /></p>
              </details>
            ))}
          </div>
        </section>
      </article>

      {meta.audience === "coach"
        ? <CtaBand title={t("site.guide.ctaCoach.title")} text={t("site.guide.ctaCoach.text")} cta={t("site.guide.ctaCoach.cta")} href="/registrieren" />
        : <CtaBand title={t("site.guide.ctaAll.title")} text={t("site.guide.ctaAll.text")} cta={t("site.guide.ctaAll.cta")} href="/rechner" />}

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="guide-more">
        <h2 id="guide-more" className="text-xl font-semibold tracking-tight">{t("site.guide.moreTitle")}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {more.map((g) => {
            const gt = guideText(locale, g.slug);
            return (
              <div key={g.slug} className="group relative flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5 hover:border-gold focus-within:border-gold">
                <Link href={`/ratgeber/${g.slug}`} className="font-semibold after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none">{gt.title}</Link>
                <span aria-hidden className="mt-3 flex items-center gap-1 text-sm font-medium text-gold">{t("site.guide.readMore")} <ArrowRight className="size-4" /></span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
