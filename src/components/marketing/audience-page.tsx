import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { ButtonLink } from "@/components/ui/button";
import { getSiteVisitor } from "@/server/site-visitor";
import { CheckList, CtaBand, PageIntro } from "./sections";

export type AudienceKey = "onlineCoaches" | "personalTrainers" | "nutritionCoaches";

export async function AudiencePage({ audience }: { audience: AudienceKey }) {
  const [{ t }, visitor] = await Promise.all([getT(), getSiteVisitor()]);
  const k = (s: string) => t(`site.audiences.${audience}.${s}` as MessageKey);
  return (
    <>
      <PageIntro title={k("title")} intro={k("intro")}>
        <div className="mt-8 flex flex-wrap gap-3">
          {!visitor.member && <ButtonLink href="/registrieren" size="lg">{t("site.audiences.cta")}</ButtonLink>}
          <ButtonLink href="/funktionen" size="lg" variant="secondary">{t("site.home.allFeatures")}</ButtonLink>
        </div>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6">
          <CheckList items={k("points")} className="grid gap-3 sm:grid-cols-2" />
        </div>
      </section>
      <CtaBand title={t("site.home.ctaTitle")} text={t("site.home.ctaText")} cta={t("marketing.ctaPrimary")} />
    </>
  );
}
