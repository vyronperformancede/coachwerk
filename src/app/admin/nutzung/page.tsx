import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadFeatureUsage, type FeatureUsage } from "@/server/admin-insights";
import { AI_COST_CENTS, pct } from "@/lib/admin-insights";
import { deAdminInsights } from "@/i18n/messages/admin-insights/de";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { FilterChips, MeterBar, pickDays } from "@/components/admin/insight-filters";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminUsage");

const DAYS = [7, 30, 90] as const;
const MODULES = Object.keys(deAdminInsights.usage.modules);

export default async function AdminUsagePage({ searchParams }: PageProps<"/admin/nutzung">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const days = pickDays((await searchParams).tage, DAYS, 30);
  let u: FeatureUsage | null = null;
  try { u = await loadFeatureUsage(days); } catch { u = null; }
  const n = (v: number) => formatNumber(v, locale);
  const label = (m: string) => {
    if (m.startsWith("ai:")) {
      const f = m.slice(3);
      return t("adminInsights.usage.ai", { feature: f in AI_COST_CENTS ? t(`adminInsights.costs.features.${f}` as MessageKey) : f });
    }
    return MODULES.includes(m) ? t(`adminInsights.usage.modules.${m}` as MessageKey) : m;
  };
  const used = new Set((u?.modules ?? []).map((m) => m.module));
  const unused = MODULES.filter((m) => !used.has(m));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminInsights.usage.title")} description={t("adminInsights.usage.subtitle")} />
      <FilterChips label={t("adminInsights.common.period")} items={DAYS.map((d) => ({ href: `/admin/nutzung?tage=${d}`, label: t("adminInsights.common.lastDays", { days: d }), active: d === days }))} />
      {!u ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <section className="grid gap-3 sm:grid-cols-3" aria-label={t("adminInsights.usage.title")}>
            <StatCard label={t("adminInsights.usage.kpi.active")} value={n(u.activeOrgs)} />
            <StatCard label={t("adminInsights.usage.kpi.coaches")} value={n(u.activeCoachOrgs)} />
            <StatCard label={t("adminInsights.usage.kpi.self")} value={n(u.activeSelfOrgs)} />
          </section>
          <Card>
            <CardBody>
              {u.modules.length === 0 ? <p className="text-sm text-fg-2">{t("adminInsights.usage.empty")}</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm tabular-nums" data-testid="admin-usage-table">
                    <thead className="text-left text-xs text-fg-3">
                      <tr>
                        <th className="py-2 pr-4 font-medium">{t("adminInsights.usage.table.module")}</th>
                        <th className="w-40 px-3 py-2 font-medium">{t("adminInsights.usage.table.share")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.usage.table.orgs")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.usage.table.coachOrgs")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminInsights.usage.table.selfOrgs")}</th>
                        <th className="py-2 pl-3 text-right font-medium">{t("adminInsights.usage.table.events")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {u.modules.map((m) => (
                        <tr key={m.module}>
                          <td className="py-2 pr-4">{label(m.module)}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <MeterBar value={m.orgs} max={u!.activeOrgs} label={label(m.module)} />
                              <span className="w-12 shrink-0 text-right text-xs text-fg-2">{formatNumber(pct(m.orgs, u!.activeOrgs), locale)} %</span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">{n(m.orgs)}</td>
                          <td className="px-3 py-2 text-right">{n(m.coachOrgs)}</td>
                          <td className="px-3 py-2 text-right">{n(m.selfOrgs)}</td>
                          <td className="py-2 pl-3 text-right">{n(m.events)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-xs text-fg-3">{t("adminInsights.usage.note")} {t("adminInsights.common.demoExcluded")}</p>
            </CardBody>
          </Card>
          {unused.length > 0 && (
            <Card>
              <CardHeader title={t("adminInsights.usage.unusedTitle")} />
              <CardBody><p className="text-sm text-fg-2">{unused.map(label).join(", ")}</p></CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
