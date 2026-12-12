import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadActivities } from "@/server/daily";
import { skipActivityAction } from "@/server/daily-actions";
import { weekStart } from "@/lib/habits";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/feedback";
import { ActivityHistory, activityName } from "@/components/daily/activity-list";
import { LogActivityForm } from "@/components/daily/daily-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("cardio");

export default async function ActivitiesPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date(requestTime()));
  const { planned, history } = await loadActivities(supabase, clientId, 50);
  const ws = weekStart(today);
  const week = history.filter((a) => a.status === "completed" && a.performed_on && a.performed_on >= ws);
  const minutes = week.reduce((s, a) => s + Number(a.duration_min ?? 0), 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("activities.title")} description={t("activities.subtitle")} />
      <p className="text-sm text-fg-2" data-testid="activity-week">{t("activities.weekTotal", { count: week.length, minutes: formatNumber(minutes, locale) })}</p>
      {planned.length > 0 && (
        <Card>
          <CardHeader title={t("activities.planned")} />
          <ul className="divide-y divide-line" data-testid="planned-activities">
            {planned.map((a) => (
              <li key={a.id} className="space-y-2 px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{activityName(a, t)} · {formatDate(a.planned_date!, locale)}</span>
                  <span className="text-sm text-fg-2">
                    {a.target_duration_min !== null && t("activities.target", { value: `${formatNumber(Number(a.target_duration_min), locale)} min` })}
                    {a.target_distance_km !== null && ` · ${formatNumber(Number(a.target_distance_km), locale, 2)} km`}
                  </span>
                </div>
                {a.coach_note && <p className="text-sm text-fg-2">{a.coach_note}</p>}
                <div className="flex flex-wrap gap-2">
                  <LogActivityForm today={today} planned={{ id: a.id, type: a.activity_type, duration: a.target_duration_min === null ? null : Number(a.target_duration_min), distance: a.target_distance_km === null ? null : Number(a.target_distance_km) }} />
                  <form action={skipActivityAction}><input type="hidden" name="id" value={a.id} /><Button type="submit" variant="ghost" size="sm">{t("activities.skip")}</Button></form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader title={t("activities.history")} action={<LogActivityForm today={today} />} />
        <CardBody>
          <ActivityHistory rows={history} t={t} locale={locale} />
          <p className="mt-3 text-xs text-fg-3">{t("activities.noCalories")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
