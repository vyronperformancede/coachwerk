import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { legalTextsActive } from "@/config/legal";
import { PageIntro } from "@/components/marketing/sections";
import { LegalBody } from "@/components/legal/legal-body";
import { LegalTranslationNotice, wantsGermanVersion } from "@/components/legal/legal-page";
import { createTranslator } from "@/i18n/translate";
import { dictionaries } from "@/i18n/dictionaries";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("withdrawal", "/widerruf");

/** Widerrufsbelehrung: Hinweis für Unternehmer und Belehrung mit Muster-Formular für Selbst-Tracker (docs/legal/widerruf.md). */
export default async function WithdrawalPage({ searchParams }: PageProps<"/widerruf">) {
  const { t, locale } = await getT();
  const german = await wantsGermanVersion(searchParams);
  const shown = german ? "de" : locale;
  return (
    <>
      <PageIntro title={german ? createTranslator(dictionaries.de)("site.withdrawal.title") : t("site.withdrawal.title")} />
      <section className="mx-auto max-w-3xl space-y-4 px-4 pb-16">
        <LegalTranslationNotice path="/widerruf" german={german} />
        {!legalTextsActive() && <Alert tone="warning">{t("site.reviewNote")}</Alert>}
        <div lang={shown}><LegalBody doc="widerruf" locale={shown} /></div>
      </section>
    </>
  );
}
