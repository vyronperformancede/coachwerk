import Link from "next/link";
import { ArrowRight, Briefcase, ShieldCheck, User } from "lucide-react";
import { getT } from "@/i18n/server";
import { PageIntro } from "@/components/marketing/sections";
import { HelpSearch } from "@/components/help/help-search";
import { areaText, articlesOf, helpAreas, searchIndex, type HelpArea } from "@/content/help";
import { canSeeAdminHelp } from "@/server/help";
import { siteMetadata } from "@/lib/site-meta";
import { contactEmails } from "@/config/legal";

export const generateMetadata = () => siteMetadata("help", "/hilfe");

const ICONS: Record<HelpArea, typeof User> = { "selbst-tracker": User, coach: Briefcase, admin: ShieldCheck };

export default async function HelpPage() {
  const [{ t, locale }, admin] = await Promise.all([getT(), canSeeAdminHelp()]);
  const areas = helpAreas.filter((a) => a !== "admin" || admin);
  const areaTitles = Object.fromEntries(helpAreas.map((a) => [a, areaText(locale, a).title]));
  return (
    <>
      <PageIntro title={t("site.help.heading")} intro={t("site.help.intro")}>
        <div className="mt-8">
          <HelpSearch entries={searchIndex(locale, admin)} label={t("site.help.searchLabel")} placeholder={t("site.help.searchPlaceholder")}
            noResults={t("site.help.noResults")} resultsLabel={t("site.help.results")} areaTitles={areaTitles} />
        </div>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-4 pb-16" aria-labelledby="help-areas">
        <h2 id="help-areas" className="mb-4 text-sm font-medium uppercase tracking-wider text-fg-3">{t("site.help.areasTitle")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {areas.map((area) => {
            const a = areaText(locale, area);
            const Icon = ICONS[area];
            return (
              <Link key={area} href={`/hilfe/${area}`}
                className="group flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-6 transition-colors hover:border-gold">
                <span className="flex size-11 items-center justify-center rounded-xl bg-gold/10 text-gold"><Icon className="size-5" aria-hidden /></span>
                <span className="mt-4 text-lg font-semibold">{a.title}</span>
                <span className="mt-2 flex-1 text-sm text-fg-2">{a.short}</span>
                <span className="mt-4 flex items-center justify-between text-sm">
                  <span className="text-fg-3">{t("site.help.articleCount", { count: articlesOf(area).length })}</span>
                  <span className="flex items-center gap-1 font-medium text-gold">{t("site.help.openArea")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                </span>
              </Link>
            );
          })}
        </div>
        <p className="mt-10 text-sm text-fg-2">
          {t("site.help.moreHelp")} <Link href="/faq" className="text-gold underline underline-offset-2">{t("site.nav.faq")}</Link> · <Link href="/kontakt" className="text-gold underline underline-offset-2">{t("site.help.contactUs")}</Link>
          {" · "}{t("site.help.orMail")} <a href={`mailto:${contactEmails.support}`} className="text-gold underline underline-offset-2">{contactEmails.support}</a>
        </p>
      </section>
    </>
  );
}
