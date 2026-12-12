import { Gauge } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireClient } from "@/server/auth";
import { loadAssessments, toSessions } from "@/server/assessments";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { AssessmentComparison } from "@/components/assessments/comparison";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("assessments");

export default async function ClientTestsPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const list = await loadAssessments(clientId);
  return (
    <>
      <PageHeader title={t("assessments.clientTitle")} description={t("assessments.clientSubtitle")} />
      {!list.length ? <EmptyState icon={<Gauge className="size-6" aria-hidden />} title={t("assessments.clientEmpty")} /> : (
        <div className="space-y-6">
          <Alert>{t("assessments.disclaimer")}</Alert>
          <Card><CardHeader title={t("assessments.comparison")} /><AssessmentComparison sessions={toSessions(list)} /></Card>
          {list.filter((a) => a.coach_comment).map((a) => (
            <Card key={a.id}><CardHeader title={a.title} description={formatDate(a.performed_on, locale)} />
              <CardBody><p className="whitespace-pre-line text-sm text-fg-2">{a.coach_comment}</p></CardBody></Card>
          ))}
        </div>
      )}
    </>
  );
}
