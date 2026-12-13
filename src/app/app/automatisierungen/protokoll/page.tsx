import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { smtpConfigured } from "@/server/email";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader, type BadgeTone } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { automationDisplayName } from "@/lib/automations/system-names";

export const generateMetadata = () => pageMetadata("automationLog");
const tone: Record<string, BadgeTone> = { pending: "info", running: "info", done: "success", sent: "success", skipped: "neutral", failed: "danger", sending: "info", cancelled: "neutral" };

export default async function AutomationLogPage() {
  const { membership } = await requirePermission("automations.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: runs }, { data: emails }] = await Promise.all([
    supabase.from("automation_runs").select("id, trigger, status, attempts, scheduled_for, finished_at, last_error, created_at, automations(name, trigger, is_system), clients(first_name, last_name)")
      .eq("organization_id", membership.organizationId).order("created_at", { ascending: false }).limit(200),
    supabase.from("email_outbox").select("id, status, attempts, created_at, sent_at").eq("organization_id", membership.organizationId).order("created_at", { ascending: false }).limit(50),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/app/automatisierungen" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("automations.title")}</Link>
      <PageHeader title={t("automations.runs.title")} description={t("automations.runs.subtitle")} />
      <Alert tone="info">{t("automations.runs.jobInfo")}</Alert>
      <Card>
        {!runs?.length ? <p className="p-4 text-sm text-fg-2">{t("automations.runs.empty")}</p> : (
          <ul className="divide-y divide-line">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.automations ? automationDisplayName(r.automations, t) : t(`automations.triggers.${r.trigger}`)}</span>
                  <span className="block text-xs text-fg-3">
                    {r.clients ? `${r.clients.first_name} ${r.clients.last_name} · ` : ""}
                    {r.status === "pending" ? t("automations.runs.scheduled", { date: formatDateTime(r.scheduled_for, locale) }) : formatDateTime(r.finished_at ?? r.created_at, locale)}
                    {r.attempts > 1 ? ` · ${t("automations.runs.attempts", { count: r.attempts })}` : ""}
                  </span>
                </span>
                <Badge tone={tone[r.status] ?? "neutral"}>{t(`automations.runs.statuses.${r.status}`)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title={t("automations.runs.emails")} />
        <CardBody className="space-y-2">
          {!smtpConfigured() && <Alert tone="warning">{t("automations.runs.emailNotConfigured")}</Alert>}
          {!emails?.length ? <p className="text-sm text-fg-2">{t("automations.runs.empty")}</p> : (
            <ul className="divide-y divide-line text-sm">
              {emails.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-fg-2">{formatDateTime(e.sent_at ?? e.created_at, locale)}</span>
                  <Badge tone={tone[e.status] ?? "neutral"}>{t(`automations.runs.emailStatuses.${e.status}` as "automations.runs.emailStatuses.sent")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
