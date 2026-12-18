import { Calculator, FlaskConical } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadCapacityStats, loadPlanEffects } from "@/server/coach-insights";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { CapacityPlanner } from "./capacity-planner";

export const generateMetadata = () => pageMetadata("coachInsights");

/** N19 Kapazitäts-Planer und N16 Plan-Wirksamkeit (Coach, alle Tarife, ohne KI). */
export default async function CoachInsightsPage() {
  const { membership } = await requirePermission("progress.view");
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date(), await loadOrgTz(membership.organizationId));
  const [stats, effects] = await Promise.all([loadCapacityStats(today), loadPlanEffects(today)]);
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);
  const pct = (x: number | null) => (x == null ? "–" : `${nf(x * 100)} %`);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={t("smart.coach.title")} description={t("smart.coach.lead")}
        actions={<ButtonLink href="/app/coach-einblicke/paketrechner" variant="secondary"><Calculator className="size-4" aria-hidden />{t("coachTools.price.link")}</ButtonLink>} />
      <CapacityPlanner stats={stats} />
      <Card data-testid="plan-effects">
        <CardHeader title={<span className="flex items-center gap-2"><FlaskConical className="size-4 text-gold" aria-hidden />{t("smart.coach.effects.title")}</span>} description={t("smart.coach.effects.lead")} />
        <CardBody className="space-y-3">
          {effects.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <thead className="text-left text-xs text-fg-3">
                  <tr><th className="py-2 pr-3 font-medium">{t("smart.coach.effects.template")}</th><th className="py-2 pr-3 text-right font-medium">{t("smart.coach.effects.clients")}</th>
                    <th className="py-2 pr-3 text-right font-medium">{t("smart.coach.effects.kg")}</th><th className="py-2 pr-3 text-right font-medium">{t("smart.coach.effects.checkins")}</th>
                    <th className="py-2 text-right font-medium">{t("smart.coach.effects.workouts")}</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {effects.map((e) => (
                    <tr key={e.templateId} data-testid="plan-effect-row">
                      <td className="py-2 pr-3 font-medium">{e.name}</td>
                      <td className="py-2 pr-3 text-right">{e.clients}</td>
                      <td className="py-2 pr-3 text-right">{e.kgPer4w == null ? "–" : `${e.kgPer4w > 0 ? "+" : ""}${nf(e.kgPer4w, 1)}`}</td>
                      <td className="py-2 pr-3 text-right">{pct(e.checkinRate)}</td>
                      <td className="py-2 text-right">{nf(e.workoutsPerWeek, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-fg-2">{t("smart.coach.effects.empty")}</p>}
          <p className="text-xs text-fg-3">{t("smart.coach.effects.note")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
