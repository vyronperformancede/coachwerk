import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadCoachHealth } from "@/server/admin-ops";
import { scoreCoach, type HealthLevel, type HealthReason } from "@/lib/admin-ops/coach-health";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { FilterChips } from "@/components/admin/insight-filters";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminCoachHealth");

const LEVELS = ["risk", "watch", "good"] as const;
const TONE = { good: "success", watch: "warning", risk: "danger" } as const;

export default async function CoachHealthPage({ searchParams }: PageProps<"/admin/coach-gesundheit">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const raw = (await searchParams).stufe;
  const filter = LEVELS.find((l) => l === raw) ?? null;
  let rows: Awaited<ReturnType<typeof loadCoachHealth>> | null = null;
  try { rows = await loadCoachHealth(); } catch { rows = null; }
  const now = new Date();
  const scored = (rows ?? []).map((r) => ({ r, ...scoreCoach(r, now) })).sort((a, b) => a.score - b.score || b.r.activeClients - a.r.activeClients);
  const count = (l: HealthLevel) => scored.filter((s) => s.level === l).length;
  const list = filter ? scored.filter((s) => s.level === filter) : scored;
  const reason = (x: HealthReason) => {
    const { key, ...params } = x;
    return t(`adminOps.health.reasons.${key}` as MessageKey, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, formatNumber(v as number, locale)])));
  };
  const n = (v: number) => formatNumber(v, locale);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminOps.health.title")} description={t("adminOps.health.lead")} />
      {!rows ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <section className="grid gap-3 sm:grid-cols-3" aria-label={t("adminOps.health.title")}>
            <StatCard label={t("adminOps.health.kpiRisk")} value={n(count("risk"))} />
            <StatCard label={t("adminOps.health.kpiWatch")} value={n(count("watch"))} />
            <StatCard label={t("adminOps.health.kpiGood")} value={n(count("good"))} />
          </section>
          <FilterChips label={t("adminOps.health.title")} items={[
            { href: "/admin/coach-gesundheit", label: t("adminOps.health.filterAll"), active: !filter },
            { href: "/admin/coach-gesundheit?stufe=risk", label: t("adminOps.health.filterRisk"), active: filter === "risk" },
            { href: "/admin/coach-gesundheit?stufe=watch", label: t("adminOps.health.filterWatch"), active: filter === "watch" },
            { href: "/admin/coach-gesundheit?stufe=good", label: t("adminOps.health.filterGood"), active: filter === "good" },
          ]} />
          {list.length === 0 ? <EmptyState title={t("adminOps.health.empty")} /> : (
            <ul className="space-y-2" data-testid="coach-health-list">
              {list.slice(0, 200).map(({ r, score, level, reasons }) => (
                <li key={r.id}>
                  <Card>
                    <CardBody className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-fg">{r.name}</p>
                          <p className="text-xs text-fg-3">
                            {t("adminOps.health.clients", { count: n(r.activeClients) })} · {r.lastSignInAt ? t("adminOps.health.lastSeen", { date: formatDate(r.lastSignInAt, locale) }) : t("adminOps.health.never")}
                            {r.plan ? ` · ${r.plan}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={TONE[level]}>{t(`adminOps.health.levels.${level}` as MessageKey)}</Badge>
                          <span className="text-sm tabular-nums text-fg-2">{t("adminOps.health.score", { score })}</span>
                        </div>
                      </div>
                      {reasons.length === 0 ? <p className="text-sm text-fg-3">{t("adminOps.health.noReasons")}</p> : (
                        <ul className="list-disc space-y-0.5 pl-5 text-sm text-fg-2">{reasons.map((x) => <li key={x.key}>{reason(x)}</li>)}</ul>
                      )}
                      <div className="flex gap-3 text-sm">
                        <Link className="text-gold hover:underline" href={`/admin/organisationen?q=${encodeURIComponent(r.name)}`}>{t("adminOps.health.openOrg")}</Link>
                        <Link className="text-gold hover:underline" href={`/admin/tarif-ansicht?org=${r.id}`}>{t("adminOps.view.open")}</Link>
                      </div>
                    </CardBody>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-fg-3">{t("adminOps.health.privacy")}</p>
        </>
      )}
    </div>
  );
}
