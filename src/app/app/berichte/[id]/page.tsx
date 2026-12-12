import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { WeeklyReportView } from "@/components/reports/weekly-report";
import { ReportCommentForm } from "../forms";
import { deleteReportAction, refreshReportDataAction, setReportStatusAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("report");

export default async function ReportDetailPage({ params }: PageProps<"/app/berichte/[id]">) {
  await requirePermission("progress.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: r } = await supabase.from("client_reports")
    .select("id, client_id, title, intro, coach_comment, sections, period_from, period_to, data, data_generated_at, status, approved_at, sent_at, read_at, clients(first_name, last_name)")
    .eq("id", id).maybeSingle();
  if (!r) notFound();
  const c = r.clients as { first_name: string; last_name: string } | null;
  const name = c ? `${c.first_name} ${c.last_name}`.trim() : "";
  const status = (s: string, label: string, variant: "primary" | "secondary" | "ghost" = "primary") => (
    <form action={setReportStatusAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={s} />
      <Button type="submit" variant={variant} size="sm">{label}</Button></form>
  );
  return (
    <>
      <Link href={`/app/berichte?tab=${r.status}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg print:hidden">← {t("weeklyReports.title")}</Link>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Badge tone={r.status === "sent" ? "success" : r.status === "approved" ? "gold" : "neutral"}>{t(`weeklyReports.status.${r.status as "draft" | "approved" | "sent"}`)}</Badge>
        {r.data_generated_at && <span className="text-xs text-fg-3">{t("weeklyReports.dataFrom", { date: formatDateTime(r.data_generated_at, locale) })}</span>}
        <span className="flex-1" />
        {r.status === "draft" && (
          <>
            <form action={refreshReportDataAction}><input type="hidden" name="id" value={id} /><Button type="submit" variant="secondary" size="sm">{t("weeklyReports.refresh")}</Button></form>
            {r.data && status("approved", t("weeklyReports.approve"))}
            <form action={deleteReportAction}><input type="hidden" name="id" value={id} /><Button type="submit" variant="ghost" size="sm">{t("common.delete")}</Button></form>
          </>
        )}
        {r.status === "approved" && <>{status("draft", t("weeklyReports.backToDraft"), "ghost")}{status("sent", t("weeklyReports.send"))}</>}
        {r.status === "sent" && <span className="text-sm text-fg-2">{t("weeklyReports.sentAt", { date: formatDateTime(r.sent_at!, locale) })}{r.read_at ? ` · ${t("weeklyReports.read")}` : ""}</span>}
      </div>
      {!r.data && <Alert tone="warning" className="mb-4">{t("weeklyReports.noDataText")}</Alert>}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <WeeklyReportView row={r} name={name} progressPath={`/app/kunden/${r.client_id}/fortschritt`} today={isoDateInTz(new Date(requestTime()))} />
        <Card className="h-fit print:hidden">
          <CardHeader title={t("weeklyReports.review")} description={t("weeklyReports.reviewHint")} />
          <CardBody><ReportCommentForm id={id} title={r.title} comment={r.coach_comment ?? ""} locked={r.status !== "draft"} /></CardBody>
        </Card>
      </div>
    </>
  );
}
