import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadTemplate } from "@/server/contracts";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ArchiveTemplateButton, TemplateForm } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("contractTemplate");

export default async function TemplatePage({ params }: PageProps<"/app/vertraege/vorlagen/[id]">) {
  const { id } = await params;
  await requirePermission("contracts.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t, locale } = await getT();
  const tpl = await loadTemplate(id);
  if (!tpl) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/vertraege/vorlagen" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("contracts.templates.title")}</Link>
      <PageHeader title={tpl.name} description={
        <span className="flex flex-wrap gap-2">
          <Badge>{t("contracts.templates.version", { n: tpl.version })}</Badge>
          {tpl.reviewed_at ? <Badge tone="success">{t("contracts.templates.reviewed", { date: formatDate(tpl.reviewed_at, locale) })}</Badge> : <Badge tone="warning">{t("contracts.templates.notReviewed")}</Badge>}
        </span>
      } actions={!tpl.archived_at ? <ArchiveTemplateButton id={tpl.id} /> : undefined} />
      {!tpl.reviewed_at && <Alert tone="warning">{t("contracts.legalDraft")}</Alert>}
      <Card><CardBody><TemplateForm tpl={tpl} /></CardBody></Card>
    </div>
  );
}
