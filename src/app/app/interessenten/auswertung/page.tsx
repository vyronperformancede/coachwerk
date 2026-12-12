import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { LEAD_STATUSES, loadLeadStats } from "@/server/leads";
import { addDaysIso } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, StatCard } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("leadAnalytics");
const RANGES = [30, 90, 365] as const;

export default async function LeadStatsPage({ searchParams }: PageProps<"/app/interessenten/auswertung">) {
  const { membership } = await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const days = RANGES.find((d) => String(d) === sp.tage) ?? 90;
  const since = addDaysIso(new Date(requestTime()).toISOString().slice(0, 10), -days);
  const stats = await loadLeadStats(membership.organizationId, since);
  const pct = (a: number, b: number) => (b > 0 ? `${formatNumber((a / b) * 100, locale, 0)} %` : "–");
  const sourceLabel = (s: string) => (["manual", "form", "referral"].includes(s) ? t(`leads.sources.${s}` as MessageKey) : s);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/app/interessenten" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.title")}</Link>
      <PageHeader title={t("leads.stats.title")} actions={
        <div className="flex flex-wrap gap-1" role="group">
          {RANGES.map((d) => <Link key={d} href={`?tage=${d}`} aria-current={d === days ? "page" : undefined} className={buttonClasses(d === days ? "secondary" : "ghost", "sm")}>{t("leads.stats.range", { days: d })}</Link>)}
        </div>
      } />
      {!stats || stats.total === 0 ? <p className="text-sm text-fg-2">{t("leads.stats.none")}</p> : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <StatCard label={t("leads.stats.total")} value={stats.total} />
            <StatCard label={t("leads.stats.won")} value={stats.won} />
            <StatCard label={t("leads.stats.conversion")} value={pct(stats.won, stats.total)} />
            <StatCard label={t("leads.stats.avgDays")} value={stats.avgDaysToWin == null ? "–" : formatNumber(stats.avgDaysToWin, locale, 1)} />
          </div>
          <Card>
            <CardHeader title={t("leads.stats.byStatus")} />
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-fg-3"><tr><th className="px-4 py-2 font-medium">{t("leads.fields.status")}</th><th className="px-4 py-2 text-right font-medium">{t("leads.stats.count")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {LEAD_STATUSES.map((s) => <tr key={s}><td className="px-4 py-2">{t(`leads.statuses.${s}`)}</td><td className="px-4 py-2 text-right tabular-nums">{stats.byStatus[s] ?? 0}</td></tr>)}
              </tbody>
            </table>
          </Card>
          <Card>
            <CardHeader title={t("leads.stats.bySource")} />
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-fg-3"><tr>
                <th className="px-4 py-2 font-medium">{t("leads.stats.source")}</th><th className="px-4 py-2 text-right font-medium">{t("leads.stats.count")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("leads.stats.won")}</th><th className="px-4 py-2 text-right font-medium">{t("leads.stats.rate")}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {stats.bySource.map((r) => (
                  <tr key={r.source}><td className="px-4 py-2">{sourceLabel(r.source)}</td><td className="px-4 py-2 text-right tabular-nums">{r.total}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.won}</td><td className="px-4 py-2 text-right tabular-nums">{pct(r.won, r.total)}</td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
