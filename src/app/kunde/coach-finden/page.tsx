import Link from "next/link";
import { Sparkles } from "lucide-react";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { ACTIVE_REQUEST, loadCoachFinderList, loadCoachFinderStatus, loadMyCoachRequest } from "@/server/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ListingSummary } from "@/components/marketplace/listing-card";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("findCoach");

/** „Coach finden“ (Premium): freigegebene Coaches mit freien Plätzen. Nur im persönlichen Bereich. */
export default async function CoachFinderPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { t, locale } = await getT();
  const [status, mine] = await Promise.all([loadCoachFinderStatus(), loadMyCoachRequest()]);
  const active = mine && ACTIVE_REQUEST.includes(mine.status) ? mine : null;
  if (!status.available && active) redirect("/kunde/coach-finden/anfrage");
  if (!status.available) {
    // Noch zu wenige freigegebene Coaches: ehrlicher Leerzustand statt Umleitung
    return (
      <div className="mx-auto max-w-3xl space-y-4" data-testid="coach-finder-soon">
        <PageHeader title={t("marketplace.finder.title")} description={t("marketplace.finder.subtitle")} />
        <EmptyState title={t("marketing.featuresFrom.soon")} text={t("marketplace.finder.soon")} />
        {!status.entitled && <Link href="/kunde/abo?funktion=coach_finder" className={buttonClasses("secondary")}>{t("marketplace.finder.toPlans")}</Link>}
      </div>
    );
  }
  if (!status.entitled) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("marketplace.finder.title")} description={t("marketplace.finder.subtitle")} />
        <Alert tone="info">{t("marketplace.finder.locked")}</Alert>
        <Link href="/kunde/abo?funktion=coach_finder" className={buttonClasses("primary")}>{t("marketplace.finder.toPlans")}</Link>
      </div>
    );
  }
  const list = await loadCoachFinderList();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("marketplace.finder.title")} description={t("marketplace.finder.subtitle")} />
      {active && (
        <Alert tone="info">
          {t("marketplace.request.banner", { coach: active.coachName })}{" "}
          <Link href="/kunde/coach-finden/anfrage" className="text-gold hover:underline">{t("marketplace.request.toRequest")}</Link>
        </Alert>
      )}
      <p className="text-sm text-fg-3">{t("marketplace.finder.privacy")}</p>
      {list.length > 0 && (
        <Link href="/kunde/coach-finden/quiz" className={buttonClasses("primary")} data-testid="coach-quiz-link">
          <Sparkles className="size-4" aria-hidden />{t("together.quiz.entry")}
        </Link>
      )}
      {list.length === 0 ? <EmptyState title={t("marketplace.finder.empty")} /> : (
        <ul className="space-y-3">
          {list.map((l) => (
            <li key={l.organizationId}>
              <Card>
                <CardBody data-testid="coach-card">
                  <ListingSummary listing={l} t={t} locale={locale}>
                    <Link href={`/kunde/coach-finden/${l.organizationId}`} className={buttonClasses("secondary")}>{t("marketplace.finder.details")}</Link>
                  </ListingSummary>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
