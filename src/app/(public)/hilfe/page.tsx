import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("help", "/hilfe");

const TOPICS = ["start", "clients", "training", "checkins", "app", "notifications", "security", "privacy"] as const;

export default async function HelpPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.help.title")} intro={t("site.help.intro")} />
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="grid gap-4 sm:grid-cols-2">
          {TOPICS.map((k) => (
            <article key={k} id={k} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <h2 className="font-semibold">{t(`site.help.topics.${k}.title` as MessageKey)}</h2>
              <p className="mt-2 text-sm text-fg-2">{t(`site.help.topics.${k}.text` as MessageKey)}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-sm text-fg-2">
          {t("site.help.moreHelp")} <Link href="/faq" className="text-gold underline underline-offset-2">{t("site.nav.faq")}</Link> · <Link href="/kontakt" className="text-gold underline underline-offset-2">{t("site.help.contactUs")}</Link>
        </p>
      </section>
    </>
  );
}
