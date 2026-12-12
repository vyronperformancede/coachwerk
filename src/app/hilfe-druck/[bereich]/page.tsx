import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { intlTag } from "@/i18n/config";
import { brand } from "@/config/brand";
import { LogoFull } from "@/components/brand/logo";
import { areaText, articleText, groupedArticles, groupTitle, isHelpArea, shotSrc } from "@/content/help";
import { canSeeHelpArea } from "@/server/help";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Druckvorlage der Bedienungsanleitung (Quelle für die PDF-Dateien, `pnpm help:pdf`).
 * Helles Layout für Druck, Titelseite in Schwarz-Gold.
 */
export default async function HelpPrintPage({ params }: PageProps<"/hilfe-druck/[bereich]">) {
  const { bereich } = await params;
  if (!isHelpArea(bereich) || !(await canSeeHelpArea(bereich))) notFound();
  const { t, locale } = await getT();
  const area = areaText(locale, bereich);
  const groups = groupedArticles(bereich);
  const date = new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  // Fortlaufende Nummer je Artikel (Inhaltsverzeichnis und Überschriften)
  const num = new Map(groups.flatMap((g) => g.articles).map((a, i) => [a.slug, i + 1]));
  return (
    <div className="help-print bg-white text-[#141414] [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
      <style>{`
        @page { size: A4; margin: 16mm 14mm; }
        .help-print { font-size: 11pt; }
        .help-print .cover { height: 265mm; break-after: page; }
        .help-print .group { break-before: page; }
        .help-print .art { break-inside: avoid; }
        @media screen { .help-print { max-width: 210mm; margin: 0 auto; padding: 16mm 14mm; } }
      `}</style>
      <section className="cover flex flex-col items-center justify-center rounded-2xl bg-[#080808] px-10 text-center text-white">
        <LogoFull width={300} priority />
        <h1 className="mt-14 text-4xl font-semibold tracking-tight text-[#CFAE5A]">{area.title}</h1>
        <p className="mt-4 max-w-md text-lg text-white/80">{area.intro}</p>
        <p className="mt-16 text-sm uppercase tracking-[0.25em] text-white/60">{t("site.help.printSubtitle", { date })}</p>
        <p className="mt-2 text-xs text-white/40">{brand.productName}</p>
      </section>

      <section className="break-after-page">
        <h2 className="mb-6 border-b-2 border-[#CFAE5A] pb-2 text-2xl font-semibold">{t("site.help.contents")}</h2>
        {groups.map(({ group, articles }) => (
          <div key={group} className="mb-4">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#9a7d33]">{groupTitle(locale, group)}</p>
            <ol className="mt-1 space-y-0.5 text-[10.5pt]">
              {articles.map((a) => <li key={a.slug}><span className="inline-block w-7 text-[#777]">{num.get(a.slug)}.</span>{articleText(locale, a.slug).title}</li>)}
            </ol>
          </div>
        ))}
      </section>

      {groups.map(({ group, articles }) => (
        <section key={group} className="group">
          <h2 className="mb-6 border-b-2 border-[#CFAE5A] pb-2 text-2xl font-semibold">{groupTitle(locale, group)}</h2>
          {articles.map((a) => {
            const text = articleText(locale, a.slug);
            const src = shotSrc(locale, a);
            const mobile = a.shot?.device === "mobile";
            return (
              <article key={a.slug} className="art mb-9">
                <h3 className="text-lg font-semibold"><span className="text-[#9a7d33]">{num.get(a.slug)}.</span> {text.title}</h3>
                <p className="mt-1 text-[#444]">{text.summary}</p>
                <div className={mobile && src ? "mt-3 flex gap-6" : "mt-3"}>
                  <div className="min-w-0 flex-1">
                    {src && !mobile && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" className="mb-4 max-h-[105mm] w-full rounded-lg border border-[#ddd] object-contain object-left-top" />
                    )}
                    <ol className="space-y-1.5">
                      {text.steps.map((s, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#CFAE5A] text-[9pt] font-semibold text-[#080808]">{i + 1}</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                    {text.tips?.length ? (
                      <div className="mt-3 rounded-lg border border-[#e8dcb8] bg-[#faf6ea] px-3 py-2 text-[10pt]">
                        <p className="font-semibold text-[#9a7d33]">{t("site.help.tipsTitle")}</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">{text.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
                      </div>
                    ) : null}
                  </div>
                  {src && mobile && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="h-[95mm] w-auto shrink-0 rounded-xl border border-[#ddd]" />
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
