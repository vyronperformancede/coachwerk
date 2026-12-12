import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadTemplates } from "@/server/contracts";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("contractTemplates");

export default async function TemplatesPage() {
  await requirePermission("contracts.manage");
  const { t, locale } = await getT();
  const templates = await loadTemplates();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/vertraege" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("contracts.title")}</Link>
      <PageHeader title={t("contracts.templates.title")} description={t("contracts.templates.text")}
        actions={<ButtonLink href="/app/vertraege/vorlagen/neu"><Plus className="size-4" aria-hidden />{t("contracts.templates.new")}</ButtonLink>} />
      <Alert tone="warning">{t("contracts.legalDraft")}</Alert>
      <Card>
        {templates.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("contracts.templates.empty")}</p> : (
          <ul className="divide-y divide-line">
            {templates.map((x) => (
              <li key={x.id}>
                <Link href={`/app/vertraege/vorlagen/${x.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1 text-sm font-medium">{x.name}</span>
                  <Badge>{t("contracts.templates.version", { n: x.version })}</Badge>
                  {x.reviewed_at ? <Badge tone="success">{t("contracts.templates.reviewed", { date: formatDate(x.reviewed_at, locale) })}</Badge>
                    : <Badge tone="warning">{t("contracts.templates.notReviewed")}</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
