import { getT } from "@/i18n/server";
import { formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadAdminSettings, loadOrgCosts, type OrgCostRow } from "@/server/admin-insights";
import { saveCostSettingsAction } from "@/server/admin-insights-actions";
import { AI_COST_CENTS, orgMonthlyCost } from "@/lib/admin-insights";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader, StatCard } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { FilterChips, pickDays } from "@/components/admin/insight-filters";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminCosts");

const DAYS = [7, 30, 90] as const;

export default async function AdminCostsPage({ searchParams }: PageProps<"/admin/kosten">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const days = pickDays((await searchParams).tage, DAYS, 30);
  let rows: OrgCostRow[] | null = null;
  try { rows = await loadOrgCosts(days); } catch { rows = null; }
  const { hostingMonthlyCents } = await loadAdminSettings();
  const money = (c: number) => formatMoney(c, locale);
  const short = (c: number) => formatMoney(c, locale, "EUR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const featureLabel = (f: string) => (f in AI_COST_CENTS ? t(`adminInsights.costs.features.${f}` as MessageKey) : f);

  const items = (rows ?? []).map((r) => ({ r, c: orgMonthlyCost({ mrrCents: r.mrrCents, calls: r.calls, days }) }))
    .sort((a, b) => a.c.marginCents - b.c.marginCents);
  const sum = (k: "revenueCents" | "aiCents" | "feeCents") => items.reduce((a, x) => a + x.c[k], 0);
  const margin = sum("revenueCents") - sum("aiCents") - sum("feeCents") - hostingMonthlyCents;
  const negatives = items.filter((x) => x.c.negative).length;
  const aiList = Object.entries(AI_COST_CENTS).map(([k, c]) => `${featureLabel(k)} ${formatMoney(c, locale)}`).join(", ");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminInsights.costs.title")} description={t("adminInsights.costs.subtitle")} />
      <FilterChips label={t("adminInsights.common.period")} items={DAYS.map((d) => ({ href: `/admin/kosten?tage=${d}`, label: t("adminInsights.common.lastDays", { days: d }), active: d === days }))} />

      {!rows ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label={t("adminInsights.costs.title")}>
            <StatCard label={t("adminInsights.costs.kpi.revenue")} value={short(sum("revenueCents"))} />
            <StatCard label={t("adminInsights.costs.kpi.fees")} value={short(sum("feeCents"))} />
            <StatCard label={t("adminInsights.costs.kpi.ai")} value={short(sum("aiCents"))} />
            <StatCard label={t("adminInsights.costs.kpi.hosting")} value={short(hostingMonthlyCents)} />
            <StatCard label={t("adminInsights.costs.kpi.margin")} value={short(margin)} hint={t("adminInsights.costs.kpi.marginHint")} />
          </section>
          {negatives > 0 && <Alert tone="warning">{t("adminInsights.costs.negativeCount", { count: negatives })}</Alert>}

          <Card>
            <CardBody>
              {items.length === 0 ? <p className="text-sm text-fg-2">{t("adminInsights.costs.empty")}</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm tabular-nums" data-testid="admin-costs-table">
                    <thead className="text-left text-xs text-fg-3">
                      <tr>
                        <th className="py-2 pr-4 font-medium">{t("adminInsights.costs.table.org")}</th>
                        <th className="px-3 py-2 font-medium">{t("adminInsights.costs.table.plan")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.costs.table.revenue")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.costs.table.fee")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.costs.table.ai")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.costs.table.margin")}</th>
                        <th className="py-2 pl-3 text-right font-medium">{t("adminInsights.costs.table.aiCalls")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {items.map(({ r, c }) => (
                        <tr key={r.id}>
                          <td className="py-2 pr-4 align-top">
                            <p className="font-medium">{r.name}</p>
                            <p className="text-xs text-fg-3">{t(`adminInsights.common.kinds.${r.kind}`)}{r.kind === "coach" ? ` · ${t("adminInsights.costs.table.clients")}: ${formatNumber(r.activeClients, locale)}` : ""}</p>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <span>{r.plan ?? t("adminInsights.costs.noPlan")}</span>
                            {r.manualGrant ? <Badge className="ml-1">{t("adminInsights.costs.manual")}</Badge> : r.status === "trialing" ? <Badge className="ml-1">{t("adminInsights.costs.trial")}</Badge> : null}
                          </td>
                          <td className="px-3 py-2 text-right align-top">{money(c.revenueCents)}</td>
                          <td className="px-3 py-2 text-right align-top">{money(c.feeCents)}</td>
                          <td className="px-3 py-2 text-right align-top">{money(c.aiCents)}</td>
                          <td className={`px-3 py-2 text-right align-top font-medium ${c.negative ? "text-danger" : ""}`}>
                            {money(c.marginCents)}
                            {c.negative && <span className="sr-only"> ({t("adminInsights.costs.negative")})</span>}
                          </td>
                          <td className="py-2 pl-3 text-right align-top">
                            <p>{formatNumber(r.aiCalls, locale)}</p>
                            {r.aiCalls > 0 && <p className="text-xs text-fg-3">{Object.entries(r.calls).map(([f, k]) => `${featureLabel(f)}: ${k}`).join(", ")}</p>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-xs text-fg-3">{t("adminInsights.costs.aiNote", { list: aiList })} {t("adminInsights.common.demoExcluded")}</p>
            </CardBody>
          </Card>
        </>
      )}

      <Card>
        <CardHeader title={t("adminInsights.costs.settingsTitle")} />
        <CardBody>
          <ActionForm action={saveCostSettingsAction} submitLabel={t("common.save")}>
            <div className="max-w-xs">
              <Field label={t("adminInsights.costs.hosting")} hint={t("adminInsights.costs.hostingHint")}>
                {(p) => <Input {...p} name="hosting" inputMode="decimal" required defaultValue={String(hostingMonthlyCents / 100).replace(".", ",")} />}
              </Field>
            </div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
