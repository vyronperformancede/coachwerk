import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { legalTextsActive } from "@/config/legal";
import { PageIntro } from "@/components/marketing/sections";
import { LegalBody } from "@/components/legal/legal-body";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("withdrawal", "/widerruf");

/** Widerrufsbelehrung: Hinweis für Unternehmer und Belehrung mit Muster-Formular für Selbst-Tracker (docs/legal/widerruf.md). */
export default async function WithdrawalPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.withdrawal.title")} />
      <section className="mx-auto max-w-3xl space-y-4 px-4 pb-16">
        {!legalTextsActive() && <Alert tone="warning">{t("site.reviewNote")}</Alert>}
        <LegalBody doc="widerruf" />
      </section>
    </>
  );
}
