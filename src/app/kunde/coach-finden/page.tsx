import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadCoachFinderList, loadCoachFinderStatus } from "@/server/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ListingSummary } from "@/components/marketplace/listing-card";

export const metadata: Metadata = { title: "Coach finden" };

/** „Coach finden“ (Premium): freigegebene Coaches mit freien Plätzen. Nur im persönlichen Bereich. */
export default async function CoachFinderPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { t } = await getT();
  const status = await loadCoachFinderStatus();
  if (!status.available) redirect("/kunde");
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
      <p className="text-sm text-fg-3">{t("marketplace.finder.privacy")}</p>
      {list.length === 0 ? <EmptyState title={t("marketplace.finder.empty")} /> : (
        <ul className="space-y-3">
          {list.map((l) => (
            <li key={l.organizationId}>
              <Card>
                <CardBody data-testid="coach-card">
                  <ListingSummary listing={l} t={t}>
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
