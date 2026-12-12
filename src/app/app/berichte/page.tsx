import Link from "next/link";
import { FileText } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ReportTemplateForm } from "./forms";
import { archiveReportTemplateAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("reports");
const TABS = ["draft", "approved", "sent", "templates"] as const;
type Tab = (typeof TABS)[number];

export default async function ReportsPage({ searchParams }: PageProps<"/app/berichte">) {
  await requirePermission("progress.view");
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "draft";
  const { t, locale } = await getT();
  const supabase = await createClient();

  const nav = (
    <nav aria-label={t("weeklyReports.title")} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((k) => (
        <Link key={k} href={`/app/berichte?tab=${k}`} aria-current={tab === k ? "page" : undefined}
          className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
          {t(`weeklyReports.tabs.${k}` as MessageKey)}
        </Link>
      ))}
    </nav>
  );
  const header = <PageHeader title={t("weeklyReports.title")} description={t("weeklyReports.subtitle")} actions={<ButtonLink href="/app/berichte/neu">{t("weeklyReports.new")}</ButtonLink>} />;

  if (tab === "templates") {
    const { data: templates } = await supabase.from("report_templates").select("id, name, intro, sections, period_days, auto_generate, weekday").is("archived_at", null).order("name");
    return (
      <>
        {header}{nav}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t("weeklyReports.newTemplate")} /><CardBody><ReportTemplateForm /></CardBody></Card>
          <div className="space-y-4">
            {(templates ?? []).map((tpl) => (
              <Card key={tpl.id}>
                <CardHeader title={tpl.name} description={tpl.auto_generate ? t("weeklyReports.autoOn", { weekday: t(`training.weekdays.${tpl.weekday}` as MessageKey) }) : t("weeklyReports.autoOff")}
                  action={<form action={archiveReportTemplateAction}><input type="hidden" name="id" value={tpl.id} /><button type="submit" className="text-sm text-fg-2 hover:text-fg">{t("common.archive")}</button></form>} />
                <CardBody><ReportTemplateForm template={tpl} /></CardBody>
              </Card>
            ))}
          </div>
        </div>
      </>
    );
  }

  const { data: rows } = await supabase.from("client_reports")
    .select("id, title, period_from, period_to, status, data_generated_at, sent_at, read_at, clients(first_name, last_name)")
    .eq("status", tab).order("period_to", { ascending: false }).limit(200);
  return (
    <>
      {header}{nav}
      {!rows?.length ? <EmptyState icon={<FileText className="size-6" aria-hidden />} title={t("weeklyReports.empty")} text={t("weeklyReports.emptyText")} /> : (
        <Card>
          <ul className="divide-y divide-line" data-testid="report-list">
            {rows.map((r) => {
              const c = r.clients as { first_name: string; last_name: string } | null;
              return (
                <li key={r.id}>
                  <Link href={`/app/berichte/${r.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
                    <span className="min-w-40 flex-1 font-medium">{c ? `${c.first_name} ${c.last_name}`.trim() : "–"}</span>
                    <span className="text-sm text-fg-2">{r.title}</span>
                    <span className="text-sm tabular-nums text-fg-3">{formatDate(r.period_from, locale)} – {formatDate(r.period_to, locale)}</span>
                    {!r.data_generated_at && <Badge tone="warning">{t("weeklyReports.noData")}</Badge>}
                    {r.status === "sent" && <Badge tone={r.read_at ? "success" : "neutral"}>{r.read_at ? t("weeklyReports.read") : t("weeklyReports.unread")}</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
