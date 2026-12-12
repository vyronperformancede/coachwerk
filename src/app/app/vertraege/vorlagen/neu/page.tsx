import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { TemplateForm } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newContractTemplate");

export default async function NewTemplatePage() {
  await requirePermission("contracts.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("contracts.templates.new")} description={t("contracts.templates.text")} />
      <Alert tone="warning">{t("contracts.legalDraft")}</Alert>
      <Card><CardBody><TemplateForm defaultName={t("contracts.templates.defaultName")} defaultBody={t("contracts.templates.defaultBody")} /></CardBody></Card>
    </div>
  );
}
