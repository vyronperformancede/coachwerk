import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/server/auth";
import { loadGoalForecasts } from "@/server/progress";
import { FORECAST_TONE } from "@/lib/progress/forecast";
import type { UnitSystem } from "@/lib/progress/series";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { metricLabel } from "./progress-view";

/**
 * Kurzfassung der Ziel-Prognose für Startseite (Kunde/Selbst-Tracker) und Kundenakte.
 * Zeigt nichts, solange kein aktives Ziel mit prognosefähigem Messwert existiert.
 */
export async function GoalForecastSummary({ clientId, orgId, today, basePath, mode, hideWeight = false }: {
  clientId: string; orgId: string; today: string; basePath: string; mode: "coach" | "client"; hideWeight?: boolean;
}) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const sys = ((await getProfile())?.unit_system as UnitSystem) ?? "metric";
  const all = await loadGoalForecasts(supabase, { clientId, orgId, today, sys });
  const items = all.filter((f) => !(hideWeight && f.goal.metric_key === "weight")).slice(0, 3);
  if (!items.length) return null;
  const nf = (v: number, d: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(v);
  return (
    <Card data-testid="goal-forecast-summary">
      <CardHeader title={t("progress.forecast.summaryTitle")} />
      <CardBody className="space-y-3">
        {items.map(({ goal, def, unit, forecast: f, targetDisplay }) => {
          const label = metricLabel(def, t);
          const line = (f.status === "projected" || f.status === "onTrack" || f.status === "ahead" || (f.status === "behind" && !(goal.target_date && goal.target_date <= today))) && f.eta
            ? t(mode === "client" ? "progress.forecast.headlineClient" : "progress.forecast.headlineCoach", { date: formatDate(f.eta, locale, "UTC") })
            : f.status === "reached" ? t(mode === "client" ? "progress.forecast.reachedClient" : "progress.forecast.reachedCoach")
            : f.status === "behind" && goal.target_date ? t("progress.forecast.overdue", { date: formatDate(goal.target_date, locale, "UTC") })
            : t(`progress.forecast.${f.status}` as MessageKey);
          return (
            <Link key={goal.id} href={`${basePath}?${new URLSearchParams({ metric: goal.metric_key }).toString()}#prognose`} className="block rounded-lg border border-line p-3 hover:border-gold">
              <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{label} → {nf(targetDisplay, def.decimals)}{unit ? ` ${unit}` : ""}</span>
                <Badge tone={FORECAST_TONE[f.status]}>{t(`progress.forecast.status.${f.status}` as MessageKey)}</Badge>
              </span>
              <span className="mt-1 block text-sm text-fg-2">{line}</span>
            </Link>
          );
        })}
      </CardBody>
    </Card>
  );
}
