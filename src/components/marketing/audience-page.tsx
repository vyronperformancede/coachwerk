import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { ButtonLink } from "@/components/ui/button";
import { getSiteVisitor } from "@/server/site-visitor";
import { parseLinks } from "@/content/ratgeber";
import { CheckList, CtaBand, JsonLd, PageIntro } from "./sections";

export type AudienceKey = "onlineCoaches" | "personalTrainers" | "nutritionCoaches";

/** Text mit internen Links (`[Text](/pfad)`). */
function Rich({ text }: { text: string }) {
  return <>{parseLinks(text).map((p, i) => p.href
    ? <Link key={i} href={p.href} className="text-gold underline underline-offset-2 hover:text-fg">{p.text}</Link>
    : <span key={i}>{p.text}</span>)}</>;
}

const plain = (s: string) => parseLinks(s).map((p) => p.text).join("");

export async function AudiencePage({ audience }: { audience: AudienceKey }) {
  const [{ t }, visitor] = await Promise.all([getT(), getSiteVisitor()]);
  const k = (s: string) => t(`site.audiences.${audience}.${s}` as MessageKey);
  const m = (s: string) => t(`site.audiencePages.${audience}.${s}` as MessageKey);
  const sections = [1, 2, 3].map((i) => ({ title: m(`s${i}t`), text: m(`s${i}`) }));
  const faq = [1, 2, 3].map((i) => ({ q: m(`q${i}`), a: m(`a${i}`) }));
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: plain(f.a) } })) }} />
      <PageIntro title={m("heading")} intro={k("intro")}>
        <div className="mt-8 flex flex-wrap gap-3">
          {!visitor.member && <ButtonLink href="/registrieren" size="lg">{t("site.audiences.cta")}</ButtonLink>}
          <ButtonLink href="/funktionen" size="lg" variant="secondary">{t("site.home.allFeatures")}</ButtonLink>
        </div>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6">
          <CheckList items={k("points")} className="grid gap-3 sm:grid-cols-2" />
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-8 px-4 pb-12 md:grid-cols-3">
        {sections.map((s) => (
          <div key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <p className="mt-3 leading-relaxed text-fg-2"><Rich text={s.text} /></p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-3xl px-4 pb-16" aria-labelledby="audience-faq">
        <h2 id="audience-faq" className="text-xl font-semibold tracking-tight">{t("site.audiencePages.faqTitle")}</h2>
        <div className="mt-4 space-y-3">
          {faq.map((f) => (
            <details key={f.q} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 open:border-gold/40">
              <summary className="cursor-pointer list-none font-medium text-fg marker:hidden">{f.q}</summary>
              <p className="mt-2 text-sm text-fg-2"><Rich text={f.a} /></p>
            </details>
          ))}
        </div>
      </section>
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
