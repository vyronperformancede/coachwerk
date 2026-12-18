import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import { requireSuperAdmin } from "@/server/auth";
import { loadAdminSettings, loadRevenueOverview } from "@/server/admin-insights";
import { saveSmallBusinessAction, saveWeeklyReportAction, sendTestReportAction } from "@/server/admin-insights-actions";
import { addMonths, averageOf, churnPct, smallBusinessStatus, type ForecastInput } from "@/lib/admin-insights";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { BarChart } from "@/components/reports/bar-chart";
import { ForecastTool } from "@/components/admin/forecast-tool";
import { SmallBusinessWatch } from "@/components/admin/small-business";
import { pageMetadata } from "@/lib/page-meta";
import { TaxExportCard } from "@/components/admin-ops/tax-export-card";

export const generateMetadata = () => pageMetadata("adminRevenue");

/** Beispielwerte (realistisches Szenario der Umsatzprognose 2027), solange es keinen Verlauf gibt. */
const SAMPLE = { newCoaches: 4, newCoachesGrowth: 1, newSelf: 25, newSelfGrowth: 8, churnCoachPct: 4, churnSelfPct: 8 };
/** Tarifmix-Annahme für den Ø-Abo-Betrag ohne zahlende Kunden */
const COACH_MIX = { starter: 0.4, professional: 0.45, business: 0.15 } as const;
const SELF_MIX = { consumer_basic: 0.5, consumer_plus: 0.35, consumer_premium: 0.15 } as const;

const berlinMonth = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
const euroInput = (cents: number | null | undefined) => (cents == null ? "" : String(Math.round(cents) / 100).replace(".", ","));

export default async function AdminRevenuePage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  let o: Awaited<ReturnType<typeof loadRevenueOverview>> | null = null;
  try { o = await loadRevenueOverview(); } catch { o = null; }
  const settings = await loadAdminSettings();
  if (!o) return (<><PageHeader title={t("adminInsights.revenue.title")} description={t("adminInsights.revenue.subtitle")} /><Alert tone="danger">{t("adminInsights.common.error")}</Alert></>);

  const now = new Date();
  const money = (c: number) => formatMoney(c, locale, "EUR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const thisMonth = berlinMonth(now);

  // Verlauf: letzte 12 Monate inkl. laufendem, fehlende Monate mit 0
  const months = Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, i - 11));
  const paidBy = new Map(o.history.map((h) => [h.month, Number(h.paidCents)]));
  const monthLabel = (m: string) => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`)).replace(/\.$/, "");
  const bars = months.map((m) => ({ key: m, label: monthLabel(m), value: paidBy.get(m) ?? 0 }));
  const hasHistory = bars.some((b) => b.value > 0);

  // Startwerte der Prognose aus Ist-Zahlen; ohne Verlauf Beispielwerte
  const mix = (m: Record<string, number>) => Math.round(Object.entries(m).reduce((s, [k, w]) => s + (o!.prices[k] ?? 0) * w, 0));
  const newC = o.recent.map((r) => r.newCoaches), newS = o.recent.map((r) => r.newSelf);
  const sample = o.payingCoaches + o.payingSelf === 0 && newC.every((v) => v === 0) && newS.every((v) => v === 0);
  const initial: ForecastInput = {
    months: 12,
    startCoaches: o.payingCoaches,
    startSelf: o.payingSelf,
    coachArpuCents: o.payingCoaches ? Math.round(o.mrrCoachCents / o.payingCoaches) : mix(COACH_MIX),
    selfArpuCents: o.payingSelf ? Math.round(o.mrrSelfCents / o.payingSelf) : mix(SELF_MIX),
    newCoaches: sample ? SAMPLE.newCoaches : averageOf(newC),
    newCoachesGrowth: sample ? SAMPLE.newCoachesGrowth : 0,
    newSelf: sample ? SAMPLE.newSelf : averageOf(newS),
    newSelfGrowth: sample ? SAMPLE.newSelfGrowth : 0,
    churnCoachPct: churnPct(o.recent.map((r) => r.churnCoaches), o.payingCoaches, SAMPLE.churnCoachPct),
    churnSelfPct: churnPct(o.recent.map((r) => r.churnSelf), o.payingSelf, SAMPLE.churnSelfPct),
  };
  const basis = sample ? t("adminInsights.revenue.forecast.basisSample")
    : t("adminInsights.revenue.forecast.basisReal", { coaches: formatNumber(o.payingCoaches, locale), self: formatNumber(o.payingSelf, locale) });

  const sb = smallBusinessStatus(Number(o.paidThisYearCents), o.mrrCents, o.smallBusiness ?? {}, now);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminInsights.revenue.title")} description={t("adminInsights.revenue.subtitle")} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label={t("adminInsights.revenue.title")}>
        <StatCard label={t("adminInsights.revenue.kpi.mrr")} value={money(o.mrrCents)}
          hint={t("adminInsights.revenue.kpi.mrrHint", { coaches: formatNumber(o.payingCoaches, locale), self: formatNumber(o.payingSelf, locale) })} />
        <StatCard label={t("adminInsights.revenue.kpi.arr")} value={money(o.mrrCents * 12)} hint={t("adminInsights.revenue.kpi.arrHint")} />
        <StatCard label={t("adminInsights.revenue.kpi.paidYear", { year: o.year })} value={money(Number(o.paidThisYearCents))}
          hint={t("adminInsights.revenue.kpi.paidYearHint", { amount: money(Number(o.paidLastYearCents)) })} />
        <StatCard label={t("adminInsights.revenue.kpi.trialing")} value={formatNumber(o.trialing, locale)}
          hint={t("adminInsights.revenue.kpi.trialingHint", { manual: formatNumber(o.manualGrants, locale) })} />
      </section>

      <Card>
        <CardHeader title={t("adminInsights.revenue.history.title")} />
        <CardBody>
          {hasHistory
            ? <BarChart data={bars} label={t("adminInsights.revenue.history.label")} format={money} />
            : <p className="text-sm text-fg-2">{t("adminInsights.revenue.history.empty")}</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("adminInsights.revenue.forecast.title")} description={t("adminInsights.revenue.forecast.subtitle")} />
        <CardBody>
          <ForecastTool initial={initial} firstMonth={addMonths(thisMonth, 1)} basis={basis} />
        </CardBody>
      </Card>

      <Card id="kleinunternehmer">
        <CardHeader title={t("adminInsights.smallBusiness.title")} description={t("adminInsights.smallBusiness.subtitle")} />
        <CardBody className="space-y-6">
          <SmallBusinessWatch s={sb} platformCents={Number(o.paidThisYearCents)} year={o.year} t={t} locale={locale} />
          <details className="rounded-lg border border-line">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{t("adminInsights.smallBusiness.settingsTitle")}</summary>
            <div className="px-4 pb-4">
              <ActionForm action={saveSmallBusinessAction} submitLabel={t("common.save")}>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={t("adminInsights.smallBusiness.prior")} hint={t("adminInsights.smallBusiness.priorHint")}>
                    {(p) => <Input {...p} name="prior" inputMode="decimal" defaultValue={euroInput(o!.smallBusiness?.priorYearTotalCents)} />}
                  </Field>
                  <Field label={t("adminInsights.smallBusiness.other")} hint={t("adminInsights.smallBusiness.otherHint")}>
                    {(p) => <Input {...p} name="other" inputMode="decimal" defaultValue={euroInput(o!.smallBusiness?.otherRevenueThisYearCents ?? 0)} />}
                  </Field>
                  <Field label={t("adminInsights.smallBusiness.warn")}>
                    {(p) => <Input {...p} name="warnPercent" type="number" min={10} max={100} defaultValue={sb.warnPercent} />}
                  </Field>
                </div>
              </ActionForm>
            </div>
          </details>
        </CardBody>
      </Card>

      <TaxExportCard />

      <Card id="wochenbericht">
        <CardHeader title={t("adminInsights.report.title")} description={t("adminInsights.report.subtitle")} />
        <CardBody className="space-y-4">
          <p className="text-sm text-fg-2">
            {settings.weeklyReport.lastSent ? t("adminInsights.report.lastSent", { date: formatDate(`${settings.weeklyReport.lastSent}T12:00:00Z`, locale) }) : t("adminInsights.report.never")}
          </p>
          <ActionForm action={saveWeeklyReportAction} submitLabel={t("common.save")}>
            <Checkbox name="enabled" label={t("adminInsights.report.enabled")} defaultChecked={settings.weeklyReport.enabled} />
          </ActionForm>
          <ActionForm action={sendTestReportAction} submitLabel={t("adminInsights.report.sendNow")} variant="secondary" />
        </CardBody>
      </Card>
    </div>
  );
}
