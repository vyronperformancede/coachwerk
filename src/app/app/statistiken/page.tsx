import { Download } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { loadOrgReport, periodFor } from "@/server/reporting";
import { PERIOD_PRESETS, pct } from "@/lib/reporting";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { PrintButton } from "@/components/reports/print-button";
import { PeriodPicker } from "@/components/reports/period-picker";
import { BarChart } from "@/components/reports/bar-chart";
import { PrintLogo } from "@/components/brand/logo";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("statistics");

export default async function ReportsPage({ searchParams }: PageProps<"/app/statistiken">) {
  const { membership } = await requirePermission("reports.view");
  const { t, locale } = await getT();
  const period = await periodFor(membership.organizationId, await searchParams);
  const r = await loadOrgReport(membership.organizationId, period.from, period.to);
  const qs = `zeitraum=${period.preset}&von=${period.from}&bis=${period.to}`;
  const n = (v: number | null | undefined, d = 0) => (v == null ? "–" : formatNumber(v, locale, d));
  const money = (c: number | null | undefined) => (c == null ? "–" : formatMoney(c, locale, r?.revenue?.currency ?? "EUR"));
  const monthLabel = (m: string) => new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

  return (
    <div className="space-y-6">
      <PrintLogo className="mb-4 hidden print:inline-flex" />
      <PageHeader title={t("reports.title")}
        description={`${t("reports.periodLabel", { from: formatDate(period.from, locale), to: formatDate(period.to, locale) })}${r?.scope === "assigned" ? ` · ${t("reports.scopeAssigned")}` : ""}`}
        actions={<>
          <a href={`/app/statistiken/export?${qs}`} className={buttonClasses("secondary", "md", "print:hidden")}><Download className="size-4" aria-hidden />{t("reports.exportCsv")}</a>
          <PrintButton label={t("reports.print")} />
        </>} />
      <PeriodPicker basePath="/app/statistiken" presets={PERIOD_PRESETS.filter((p) => p !== "individuell")} current={period.preset} from={period.from} to={period.to} t={t} />
      {!r ? <Alert tone="danger">{t("reports.error")}</Alert> : (
        <>
          <section aria-labelledby="rep-clients" className="space-y-3">
            <h2 id="rep-clients" className="text-lg font-semibold">{t("reports.sections.clients")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label={t("reports.kpi.clients")} value={n(r.clients.total)} hint={`${t("reports.kpi.active")} ${n(r.clients.active)} · ${t("reports.kpi.paused")} ${n(r.clients.paused)} · ${t("reports.kpi.onboarding")} ${n(r.clients.onboarding)}`} />
              <StatCard label={t("reports.kpi.new")} value={n(r.clients.new)} hint={`${t("reports.kpi.cancelled")} ${n(r.clients.cancelled)} · ${t("reports.kpi.completed")} ${n(r.clients.completed)}`} />
              <StatCard label={t("reports.kpi.churnRate")} value={pct(r.clients.churnRate, locale)} hint={t("reports.kpi.churnHint", { count: r.clients.activeAtStart })} />
              <StatCard label={t("reports.kpi.retentionRate")} value={pct(r.clients.retentionRate, locale)} hint={t("reports.kpi.retentionHint")} />
              <StatCard label={t("reports.kpi.avgDuration")} value={r.clients.avgDurationMonths == null ? "–" : t("reports.kpi.months", { value: n(r.clients.avgDurationMonths, 1) })} />
              <StatCard label={t("reports.kpi.avgTerm")} value={r.contracts.avgTermMonths == null ? "–" : t("reports.kpi.months", { value: n(r.contracts.avgTermMonths, 1) })} />
              <StatCard label={t("reports.kpi.contractsEnding")} value={n(r.contracts.ending)} />
            </div>
          </section>

          <section aria-labelledby="rep-revenue" className="space-y-3">
            <h2 id="rep-revenue" className="text-lg font-semibold">{t("reports.sections.revenue")}</h2>
            {r.revenue ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label={t("reports.kpi.revenue")} value={money(r.revenue.totalCents)} />
                <StatCard label={t("reports.kpi.payingClients")} value={n(r.revenue.payingClients)} />
                <StatCard label={t("reports.kpi.avgRevenue")} value={money(r.revenue.avgPerClientCents)} />
                <StatCard label={t("reports.kpi.openAmount")} value={money(r.revenue.openCents)} />
              </div>
            ) : <p className="text-sm text-fg-3">{t("reports.noRevenueAccess")}</p>}
          </section>

          <section aria-labelledby="rep-engagement" className="space-y-3">
            <h2 id="rep-engagement" className="text-lg font-semibold">{t("reports.sections.engagement")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label={t("reports.kpi.checkinRate")} value={pct(r.checkins.rate, locale)} hint={t("reports.kpi.checkinHint", { submitted: r.checkins.submitted, due: r.checkins.due, overdue: r.checkins.overdue })} />
              <StatCard label={t("reports.kpi.participation")} value={pct(r.training.participationRate, locale)} hint={t("reports.kpi.participationHint", { training: r.training.trainingClients, active: r.training.activeClients })} />
              <StatCard label={t("reports.kpi.sessions")} value={n(r.training.sessions)} hint={r.training.sessionsPerClientWeek == null ? undefined : t("reports.kpi.sessionsPerWeek", { value: n(r.training.sessionsPerClientWeek, 1) })} />
              <StatCard label={t("reports.kpi.taskRate")} value={pct(r.tasks.rate, locale)} hint={t("reports.kpi.taskHint", { done: r.tasks.done, total: r.tasks.total })} />
            </div>
          </section>

          <section aria-labelledby="rep-appts" className="space-y-3">
            <h2 id="rep-appts" className="text-lg font-semibold">{t("reports.sections.appointments")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label={t("reports.kpi.scheduled")} value={n(r.appointments.scheduled)} />
              <StatCard label={t("reports.kpi.held")} value={n(r.appointments.completed)} />
              <StatCard label={t("reports.kpi.apptCancelled")} value={n(r.appointments.cancelled)} />
              <StatCard label={t("reports.kpi.noShow")} value={n(r.appointments.noShow)} />
            </div>
          </section>

          <Card className="break-inside-avoid">
            <CardHeader title={t("reports.sections.monthly")} />
            <CardBody className="space-y-4">
              {r.monthly.length > 1 && (
                <BarChart label={t("reports.monthly.chart")} format={(v) => formatNumber(v, locale)}
                  data={r.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), value: m.active }))} />
              )}
              <div tabIndex={0} className="overflow-x-auto">
                <table className="w-full text-sm" data-testid="report-monthly">
                  <thead className="text-left text-xs text-fg-3">
                    <tr>
                      <th className="py-2 pr-3 font-medium">{t("reports.monthly.month")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.monthly.new")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.monthly.cancelled")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.monthly.active")}</th>
                      {r.revenue && <th className="py-2 text-right font-medium">{t("reports.monthly.revenue")}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.monthly.map((m) => (
                      <tr key={m.month}>
                        <td className="py-2 pr-3">{monthLabel(m.month)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(m.new)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(m.cancelled)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(m.active)}</td>
                        {r.revenue && <td className="py-2 text-right tabular-nums">{money(m.revenueCents)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          {r.staff && (
            <Card className="break-inside-avoid">
              <CardHeader title={t("reports.sections.staff")} />
              <CardBody tabIndex={0} className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-fg-3">
                    <tr>
                      <th className="py-2 pr-3 font-medium">{t("reports.staff.name")}</th>
                      <th className="py-2 pr-3 font-medium">{t("reports.staff.role")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.staff.clients")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.staff.checkins")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.staff.appointments")}</th>
                      <th className="py-2 pr-3 text-right font-medium">{t("reports.staff.tasks")}</th>
                      <th className="py-2 text-right font-medium">{t("reports.staff.messages")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.staff.map((s, i) => (
                      <tr key={i}>
                        <td className="py-2 pr-3">{s.name}</td>
                        <td className="py-2 pr-3 text-fg-2">{t(`team.roles.${s.role}` as MessageKey)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(s.clients)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(s.checkinsReviewed)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(s.appointmentsHeld)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{n(s.tasksDone)}</td>
                        <td className="py-2 text-right tabular-nums">{n(s.messagesSent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
          <p className="text-xs text-fg-3">{t("reports.generated", { date: formatDate(period.today, locale) })}</p>
        </>
      )}
    </div>
  );
}
