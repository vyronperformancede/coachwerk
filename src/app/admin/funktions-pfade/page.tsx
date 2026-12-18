import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadFeaturePaths } from "@/server/admin-ops";
import { featurePaths } from "@/lib/admin-ops/feature-paths";
import { deAdminInsights } from "@/i18n/messages/admin-insights/de";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, PageHeader, StatCard } from "@/components/ui/feedback";
import { FilterChips, MeterBar, pickDays } from "@/components/admin/insight-filters";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminFeaturePaths");

const DAYS = [90, 180, 365] as const;
const MODULES = Object.keys(deAdminInsights.usage.modules);

export default async function FeaturePathsPage({ searchParams }: PageProps<"/admin/funktions-pfade">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const days = pickDays(sp.tage, DAYS, 365);
  const kind = sp.art === "coach" || sp.art === "personal" ? sp.art : null;
  let data: Awaited<ReturnType<typeof loadFeaturePaths>> | null = null;
  try { data = await loadFeaturePaths(days, kind); } catch { data = null; }
  const n = (v: number) => formatNumber(v, locale);
  const pct = (v: number) => `${formatNumber(Math.round(v * 1000) / 10, locale, 1)} %`;
  const label = (m: string) => (MODULES.includes(m) ? t(`adminInsights.usage.modules.${m}` as MessageKey) : m);
  const href = (d: number, k: string | null) => `/admin/funktions-pfade?tage=${d}${k ? `&art=${k}` : ""}`;
  const res = data ? featurePaths(data) : null;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminOps.paths.title")} description={t("adminOps.paths.lead")} />
      <div className="flex flex-wrap gap-4">
        <FilterChips label={t("adminInsights.common.period")} items={DAYS.map((d) => ({ href: href(d, kind), label: t("adminOps.paths.period", { days: d }), active: d === days }))} />
        <FilterChips label={t("adminOps.paths.all")} items={[
          { href: href(days, null), label: t("adminOps.paths.all"), active: !kind },
          { href: href(days, "coach"), label: t("adminOps.paths.coaches"), active: kind === "coach" },
          { href: href(days, "personal"), label: t("adminOps.paths.self"), active: kind === "personal" },
        ]} />
      </div>
      {!data || !res ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <section className="grid gap-3 sm:grid-cols-3" aria-label={t("adminOps.paths.title")}>
            <StatCard label={t("adminOps.paths.kpiTotal")} value={n(data.total)} />
            <StatCard label={t("adminOps.paths.kpiPaid")} value={n(data.paid)} />
            <StatCard label={t("adminOps.paths.kpiRate")} value={pct(res.baseline)} />
          </section>
          <Card>
            <CardBody>
              {res.rows.length === 0 ? <p className="text-sm text-fg-2">{t("adminOps.paths.empty")}</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm tabular-nums" data-testid="feature-paths-table">
                    <thead className="text-left text-xs text-fg-3">
                      <tr>
                        <th className="py-2 pr-4 font-medium">{t("adminOps.paths.module")}</th>
                        <th className="w-40 px-3 py-2 font-medium">{t("adminOps.paths.share")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminOps.paths.orgs")}</th>
                        <th className="px-3 py-2 text-right font-medium">{t("adminOps.paths.rate")}</th>
                        <th className="py-2 pl-3 text-right font-medium">{t("adminOps.paths.lift")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {res.rows.map((r) => (
                        <tr key={r.module}>
                          <td className="py-2 pr-4">{label(r.module)}</td>
                          <td className="px-3 py-2"><MeterBar value={r.orgs} max={data!.total} label={label(r.module)} /></td>
                          <td className="px-3 py-2 text-right">{n(r.orgs)}</td>
                          <td className="px-3 py-2 text-right">{pct(r.paidRate)}</td>
                          <td className="py-2 pl-3 text-right">
                            {r.lift == null ? <span className="text-xs text-fg-3">{t("adminOps.paths.little")}</span>
                              : <Badge tone={r.lift >= 1.2 ? "success" : r.lift <= 0.8 ? "warning" : "neutral"}>{t("adminOps.paths.liftValue", { lift: formatNumber(r.lift, locale, 1) })}</Badge>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
          <p className="text-xs text-fg-3">{t("adminOps.paths.note")}</p>
        </>
      )}
    </div>
  );
}
