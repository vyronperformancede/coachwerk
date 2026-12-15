import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { JsonLd, PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("faq", "/faq");

export const FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10"] as const;

export default async function FaqPage() {
  const { t } = await getT();
  const items = FAQ_KEYS.map((k) => ({ q: t(`site.faq.items.${k}.q` as MessageKey), a: t(`site.faq.items.${k}.a` as MessageKey) }));
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) }} />
      <PageIntro title={t("site.faq.heading")} intro={t("site.faq.intro")} />
      <section className="mx-auto max-w-3xl space-y-3 px-4 pb-16">
        {items.map((i) => (
          <details key={i.q} className="group rounded-[var(--radius-card)] border border-line bg-surface p-4 open:border-gold/40">
            <summary className="cursor-pointer list-none font-medium text-fg marker:hidden">{i.q}</summary>
            <p className="mt-2 text-sm text-fg-2">{i.a}</p>
          </details>
        ))}
        <p className="pt-4 text-sm text-fg-2">{t("site.help.moreHelp")} <Link href="/kontakt" className="text-gold underline underline-offset-2">{t("site.help.contactUs")}</Link></p>
      </section>
    </>
  );
}
