import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadFunnel, type FunnelRow } from "@/server/admin-insights";
import { parseFunnelSource, pct } from "@/lib/admin-insights";
import { publicEnv } from "@/lib/env";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { FilterChips, pickDays } from "@/components/admin/insight-filters";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminFunnel");

const DAYS = [30, 90, 365] as const;
const STEPS = ["registered", "active", "paid", "paying"] as const;

export default async function AdminFunnelPage({ searchParams }: PageProps<"/admin/trichter">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const days = pickDays(sp.tage, DAYS, 90);
  const kind = sp.art === "coach" ? "coach" : sp.art === "selbst" ? "personal" : null;
  const kindParam = kind === "coach" ? "coach" : kind === "personal" ? "selbst" : "";
  let rows: FunnelRow[] | null = null;
  try { rows = await loadFunnel(days, kind); } catch { rows = null; }
  const n = (v: number) => formatNumber(v, locale);
  const href = (d: number, a: string) => `/admin/trichter?tage=${d}${a ? `&art=${a}` : ""}`;
  const totals = STEPS.reduce((acc, s) => ({ ...acc, [s]: (rows ?? []).reduce((a, r) => a + Number(r[s]), 0) }), {} as Record<(typeof STEPS)[number], number>);
  const sourceLabel = (source: string) => {
    const p = parseFunnelSource(source);
    return p.kind === "utm" ? t("adminInsights.funnel.utm", { value: p.value }) : t(`adminInsights.funnel.sources.${p.key}` as MessageKey);
  };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminInsights.funnel.title")} description={t("adminInsights.funnel.subtitle")} />
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <FilterChips label={t("adminInsights.common.period")} items={DAYS.map((d) => ({ href: href(d, kindParam), label: t("adminInsights.common.lastDays", { days: d }), active: d === days }))} />
        <FilterChips label={t("adminInsights.common.kind")} items={[
          { href: href(days, ""), label: t("adminInsights.common.all"), active: !kind },
          { href: href(days, "coach"), label: t("adminInsights.common.coaches"), active: kind === "coach" },
          { href: href(days, "selbst"), label: t("adminInsights.common.self"), active: kind === "personal" },
        ]} />
      </div>

      {!rows ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <Card>
            <CardBody>
              <ol className="grid gap-3 sm:grid-cols-4" aria-label={t("adminInsights.funnel.chartLabel")} data-testid="admin-funnel-steps">
                {STEPS.map((s, i) => (
                  <li key={s} className="rounded-lg border border-line p-4">
                    <p className="text-xs text-fg-3">{i + 1}. {t(`adminInsights.funnel.steps.${s}`)}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">{n(totals[s])}</p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <div className="h-full rounded-full bg-gold" style={{ width: `${totals.registered ? (totals[s] / totals.registered) * 100 : 0}%` }} />
                    </div>
                    {i > 0 && <p className="mt-1 text-xs tabular-nums text-fg-2">{formatNumber(pct(totals[s], totals.registered), locale, 1)} %</p>}
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-fg-3">{t("adminInsights.funnel.activeHint")}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("adminInsights.funnel.table.source")} />
            <CardBody>
              {rows.length === 0 ? <p className="text-sm text-fg-2">{t("adminInsights.funnel.empty")}</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm tabular-nums" data-testid="admin-funnel-table">
                    <thead className="text-left text-xs text-fg-3">
                      <tr>
                        <th className="py-2 pr-4 font-medium">{t("adminInsights.funnel.table.source")}</th>
                        {STEPS.map((s) => <th key={s} className="px-3 py-2 text-right font-medium">{t(`adminInsights.funnel.table.${s}`)}</th>)}
                        <th className="py-2 pl-3 text-right font-medium">{t("adminInsights.funnel.table.conversion")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {rows.map((r) => (
                        <tr key={r.source}>
                          <td className="py-2 pr-4">{sourceLabel(r.source)}</td>
                          {STEPS.map((s) => <td key={s} className="px-3 py-2 text-right">{n(Number(r[s]))}</td>)}
                          <td className="py-2 pl-3 text-right">{formatNumber(pct(Number(r.paid), Number(r.registered)), locale, 1)} %</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("adminInsights.funnel.howTitle")} />
            <CardBody className="space-y-2 text-sm text-fg-2">
              <p>{t("adminInsights.funnel.how")}</p>
              <p>{t("adminInsights.funnel.tip", { example: `${site}/registrieren?utm_source=instagram&utm_campaign=coaches` })}</p>
              <p className="text-xs text-fg-3">{t("adminInsights.common.demoExcluded")}</p>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
