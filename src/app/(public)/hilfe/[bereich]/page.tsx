import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Download, Lock } from "lucide-react";
import { getT } from "@/i18n/server";
import { ButtonLink } from "@/components/ui/button";
import { HelpSearch } from "@/components/help/help-search";
import { HelpCrumbs } from "@/components/help/help-parts";
import { areaText, articleText, groupedArticles, groupTitle, helpAreas, isHelpArea, searchIndex } from "@/content/help";
import { canSeeHelpArea } from "@/server/help";

export async function generateMetadata({ params }: PageProps<"/hilfe/[bereich]">): Promise<Metadata> {
  const { bereich } = await params;
  if (!isHelpArea(bereich)) return {};
  const { locale } = await getT();
  const a = areaText(locale, bereich);
  return { title: a.title, description: a.intro, alternates: { canonical: `/hilfe/${bereich}` }, robots: bereich === "admin" ? { index: false, follow: false } : undefined };
}

export default async function HelpAreaPage({ params }: PageProps<"/hilfe/[bereich]">) {
  const { bereich } = await params;
  if (!isHelpArea(bereich) || !(await canSeeHelpArea(bereich))) notFound();
  const { t, locale } = await getT();
  const area = areaText(locale, bereich);
  const areaTitles = Object.fromEntries(helpAreas.map((a) => [a, areaText(locale, a).title]));
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:pt-12">
      <HelpCrumbs label={t("site.help.breadcrumb")} items={[{ href: "/hilfe", label: t("site.help.title") }, { label: area.title }]} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{area.title}</h1>
          <p className="mt-3 max-w-2xl text-lg text-fg-2">{area.intro}</p>
          {bereich === "admin" && <p className="mt-3 flex items-center gap-2 text-sm text-gold"><Lock className="size-4" aria-hidden /> {t("site.help.adminOnly")}</p>}
        </div>
        <ButtonLink href={`/hilfe/${bereich}/pdf`} variant="secondary"><Download className="size-4" aria-hidden /> {t("site.help.downloadPdf")}</ButtonLink>
      </div>
      <div className="mt-8">
        <HelpSearch entries={searchIndex(locale, bereich === "admin").filter((e) => e.area === bereich)} label={t("site.help.searchLabel")}
          placeholder={t("site.help.searchPlaceholder")} noResults={t("site.help.noResults")} resultsLabel={t("site.help.results")} areaTitles={areaTitles} />
      </div>
      <div className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2">
        {groupedArticles(bereich).map(({ group, articles }) => (
          <section key={group} aria-labelledby={`g-${group}`}>
            <h2 id={`g-${group}`} className="mb-3 text-sm font-medium uppercase tracking-wider text-gold">{groupTitle(locale, group)}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
              {articles.map((a) => {
                const text = articleText(locale, a.slug);
                return (
                  <li key={a.slug}>
                    <Link href={`/hilfe/${bereich}/${a.slug}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-bg-2">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{text.title}</span>
                        <span className="mt-0.5 block text-sm text-fg-2">{text.summary}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
