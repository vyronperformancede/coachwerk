import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadEmailTemplates } from "@/server/leads";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { EmailTemplateForm } from "@/components/leads/lead-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("emailTemplates");

export default async function TemplatesPage() {
  await requirePermission("leads.manage");
  const { t } = await getT();
  const templates = await loadEmailTemplates();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/interessenten" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.title")}</Link>
      <PageHeader title={t("leads.templates.title")} description={t("leads.templates.text")} />
      <Card>
        <CardHeader title={t("leads.templates.add")} />
        <CardBody><EmailTemplateForm /></CardBody>
      </Card>
      {templates.length === 0 ? <p className="text-sm text-fg-2">{t("leads.templates.empty")}</p> : templates.map((x) => (
        <Card key={x.id}>
          <CardHeader title={x.name} />
          <CardBody><EmailTemplateForm template={x} /></CardBody>
        </Card>
      ))}
    </div>
  );
}
