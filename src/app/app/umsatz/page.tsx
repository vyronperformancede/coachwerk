import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CalendarClock, FileSignature, Hourglass, Radar, UserMinus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { loadRevenueCockpit } from "@/server/revenue-cockpit";
import type { CockpitHint, HintKind } from "@/lib/revenue-cockpit";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { RevenueChart } from "@/components/reports/revenue-chart";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("revenueCockpit");

const ICONS: Record<HintKind, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  overdue: AlertTriangle, cancelled: UserMinus, expiring: CalendarClock, atRisk: Radar, pending: Hourglass, upgrade: ArrowUpRight, noContract: FileSignature,
};
const TONE: Record<HintKind, string> = {
  overdue: "text-danger", cancelled: "text-danger", expiring: "text-warning", atRisk: "text-warning", pending: "text-fg-2", upgrade: "text-gold", noContract: "text-fg-2",
};
const SHOWN = 12;

function hintHref(h: CockpitHint): string {
  const pkg = h.packageId ? `&paket=${h.packageId}` : "";
  switch (h.kind) {
    case "overdue": return "/app/zahlungen?filter=ueberfaellig";
    case "cancelled": return `/app/kunden/${h.clientId}`;
    case "expiring": return `/app/vertraege/neu?kunde=${h.clientId}${pkg}`;
    case "atRisk": return "/app/kundenbindung";
    case "pending": return `/app/vertraege/${h.contractId}`;
    case "upgrade": return `/app/vertraege/neu?kunde=${h.clientId}${pkg}`;
    case "noContract": return `/app/vertraege/neu?kunde=${h.clientId}`;
  }
}

export default async function RevenueCockpitPage({ searchParams }: PageProps<"/app/umsatz">) {
  await requireFeature("finance");
  const { membership } = await requirePermission("payments.view");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const showAll = sp.alle === "1";
  let c: Awaited<ReturnType<typeof loadRevenueCockpit>> | null = null;
  try { c = await loadRevenueCockpit(membership.organizationId); } catch { c = null; }
  if (!c) return (<><PageHeader title={t("revenue.title")} description={t("revenue.subtitle")} /><Alert tone="danger">{t("revenue.error")}</Alert></>);

  const money = (v: number) => formatMoney(v, locale, c.currency);
  const short = (v: number) => formatMoney(v, locale, c.currency, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  // Achse nur mit Monatskürzel (16 Säulen); Jahr steht im Tooltip und in der Tabelle
  const monthLabel = (m: string) => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`)).replace(/\.$/, "");
  const monthLong = (m: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
  const current = c.history.at(-1)!;
  const bars = [
    ...c.history.map((m) => ({ key: m.month, label: monthLabel(m.month), title: monthLong(m.month), paid: m.paidCents, secured: m.securedCents, likely: m.likelyCents, forecast: false })),
    ...c.forecast.map((m) => ({ key: m.month, label: monthLabel(m.month), title: monthLong(m.month), paid: 0, secured: m.securedCents, likely: m.likelyCents, forecast: true })),
  ];
  const hints = showAll ? c.hints : c.hints.slice(0, SHOWN);
  const vars = (h: CockpitHint) => ({
    name: h.clientName ?? "", date: h.date ? formatDate(h.date, locale) : "", amount: money(h.valueCents),
    count: h.count ?? 0, package: h.packageName ?? "",
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("revenue.title")} description={t("revenue.subtitle")} />

      <section aria-label={t("revenue.title")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="revenue-kpis">
        <StatCard label={t("revenue.kpi.thisMonth")} value={money(c.paidThisMonthCents)} hint={t("revenue.kpi.lastMonth", { amount: money(c.paidLastMonthCents) })} />
        <StatCard label={t("revenue.kpi.expectedRest")} value={money(c.expectedRestCents)} hint={t("revenue.kpi.expectedRestHint")} />
        <StatCard label={t("revenue.kpi.mrr")} value={money(c.mrrCents)} hint={t("revenue.kpi.mrrHint", { count: c.recurringClients })} />
        <StatCard label={t("revenue.kpi.forecast")} value={money(c.forecastTotalCents)} hint={t("revenue.kpi.forecastHint", { amount: money(c.forecastSecuredCents) })} />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="min-w-0">
          <CardHeader title={t("revenue.chart.title")} />
          <CardBody className="space-y-4">
            <RevenueChart data={bars} label={t("revenue.chart.label")} format={short} forecastLabel={t("revenue.chart.forecastMark")}
              legend={{ paid: t("revenue.chart.paid"), secured: t("revenue.chart.secured"), likely: t("revenue.chart.likely") }} />
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="revenue-forecast">
                <thead className="text-left text-xs text-fg-3">
                  <tr>
                    <th className="py-2 pr-3 font-medium">{t("revenue.table.month")}</th>
                    <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">{t("revenue.table.paid")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("revenue.table.secured")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("revenue.table.likely")}</th>
                    <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">{t("revenue.table.atRisk")}</th>
                    <th className="py-2 text-right font-medium">{t("revenue.table.total")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[current, ...c.forecast].map((m) => (
                    <tr key={m.month}>
                      <td className="py-2 pr-3">{m.month === c.month ? t("revenue.table.current", { month: monthLong(m.month) }) : monthLong(m.month)}</td>
                      <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{m.paidCents ? money(m.paidCents) : "–"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{money(m.securedCents)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{money(m.likelyCents)}</td>
                      <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{m.atRiskCents ? money(m.atRiskCents) : "–"}</td>
                      <td className="py-2 text-right font-medium tabular-nums">{money(m.paidCents + m.securedCents + m.likelyCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader title={t("revenue.hints.title")} />
          {hints.length ? (
            <ul className="divide-y divide-line" data-testid="revenue-hints">
              {hints.map((h, i) => {
                const Icon = ICONS[h.kind];
                return (
                  <li key={`${h.kind}-${h.contractId ?? h.clientId ?? i}`} data-kind={h.kind} className="flex gap-3 px-5 py-3">
                    <Icon className={`mt-0.5 size-4 shrink-0 ${TONE[h.kind]}`} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{t(`revenue.hints.${h.kind}.title` as MessageKey, vars(h))}</p>
                      <p className="mt-0.5 text-xs text-fg-2">{t(`revenue.hints.${h.kind}.text` as MessageKey, vars(h))}</p>
                      <Link href={hintHref(h)} className="mt-1 inline-flex min-h-8 items-center text-sm text-gold hover:text-gold-light">{t(`revenue.hints.${h.kind}.action` as MessageKey)}</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <CardBody><p className="text-sm text-fg-3">{t("revenue.hints.none")}</p></CardBody>}
          {!showAll && c.hints.length > SHOWN && (
            <CardBody className="border-t border-line">
              <Link href="/app/umsatz?alle=1" className={buttonClasses("secondary", "sm")}>{t("revenue.hints.more", { count: c.hints.length - SHOWN })}</Link>
            </CardBody>
          )}
        </Card>
      </div>

      <details className="rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4 text-sm">
        <summary className="cursor-pointer font-medium">{t("revenue.how.title")}</summary>
        <ul className="mt-3 space-y-1.5 text-fg-2">
          {(["paid", "secured", "likely", "overdue", "upgrade"] as const).map((k) => <li key={k} className="flex gap-2"><span aria-hidden className="text-fg-3">•</span>{t(`revenue.how.${k}`)}</li>)}
        </ul>
        <p className="mt-3 text-xs text-fg-3">{t("revenue.otherCurrency", { currency: c.currency })}</p>
      </details>
    </div>
  );
}
