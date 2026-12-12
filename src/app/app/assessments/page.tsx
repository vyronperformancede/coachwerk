import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { AssessmentTest } from "@/lib/assessments";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { AssessmentTemplateForm } from "./forms";
import { archiveAssessmentTemplateAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("assessments");

export default async function AssessmentTemplatesPage() {
  await requirePermission("training.manage");
  const { t } = await getT();
  const supabase = await createClient();
  const { data: templates } = await supabase.from("assessment_templates").select("id, name, description, tests").is("archived_at", null).order("name");
  return (
    <>
      <PageHeader title={t("assessments.title")} description={t("assessments.subtitle")} />
      <Alert className="mb-6">{t("assessments.disclaimer")}</Alert>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title={t("assessments.newTemplate")} /><CardBody><AssessmentTemplateForm /></CardBody></Card>
        <div className="space-y-4" data-testid="assessment-templates">
          {!templates?.length && <p className="text-sm text-fg-3">{t("assessments.noTemplates")}</p>}
          {(templates ?? []).map((tpl) => {
            const tests = tpl.tests as unknown as AssessmentTest[];
            return (
              <Card key={tpl.id}>
                <CardHeader title={tpl.name} description={t("assessments.testCount", { count: tests.length })}
                  action={<form action={archiveAssessmentTemplateAction}><input type="hidden" name="id" value={tpl.id} /><button type="submit" className="text-sm text-fg-2 hover:text-fg">{t("common.archive")}</button></form>} />
                <CardBody>
                  <details>
                    <summary className="cursor-pointer text-sm text-fg-2">{t("common.edit")}</summary>
                    <div className="mt-4"><AssessmentTemplateForm template={{ ...tpl, tests }} /></div>
                  </details>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </div>
    </>
  );
}
