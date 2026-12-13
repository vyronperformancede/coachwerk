import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { legalTextsActive } from "@/config/legal";
import { ButtonLink } from "@/components/ui/button";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("cancel", "/kuendigung");

export default async function CancelPage() {
  const { t } = await getT();
  return (
    <>
      <PageIntro title={t("site.cancel.title")} />
      <section className="mx-auto max-w-3xl space-y-6 px-4 pb-16">
        {!legalTextsActive() && <Alert tone="warning">{t("site.reviewNote")}</Alert>}
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">{t("site.cancel.coachTitle")}</h2>
          <p className="text-fg-2">{t("site.cancel.coachText")}</p>
          <ButtonLink href="/app/einstellungen/abo" variant="secondary">{t("site.cancel.openSettings")}</ButtonLink>
        </div>
        <div className="space-y-2" data-testid="cancel-self">
          <h2 className="text-lg font-semibold">{t("site.cancel.selfTitle")}</h2>
          <p className="text-fg-2">{t("site.cancel.selfText")}</p>
          <ButtonLink href="/kunde/abo/kuendigen">{t("site.cancel.selfButton")}</ButtonLink>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">{t("site.cancel.clientTitle")}</h2>
          <p className="text-fg-2">{t("site.cancel.clientText")}</p>
        </div>
      </section>
    </>
  );
}
