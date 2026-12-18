import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requestTime } from "@/lib/time";
import { isoDateInTz } from "@/lib/training-schedule";
import { addDays, completionRate, streak, weekProgress } from "@/lib/habits";
import { loadActivities, loadHabits } from "@/server/daily";
import { deleteActivityAction, setHabitStateAction } from "@/server/daily-actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { WeekDots } from "./week-dots";
import { ActivityHistory, activityName } from "./activity-list";
import { HabitCommentForm, HabitForm, PlanActivityForm } from "./daily-forms";

/** Gewohnheiten + Aktivitäten im Kundenprofil (Team). */
export async function ClientDailyPanel({ clientId, canEdit }: { clientId: string; canEdit: boolean }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date(requestTime()));
  const [{ habits, logMaps, comments }, { planned, history }] = await Promise.all([
    loadHabits(supabase, clientId, today, { includePaused: true }),
    loadActivities(supabase, clientId, 5),
  ]);
  // Serien-Joker der Person zählen für die Serie mit
  const { data: jokerRows } = habits.some((h) => h.streaks_enabled)
    ? await supabase.from("streak_jokers").select("habit_id, joker_date").eq("client_id", clientId).gte("joker_date", addDays(today, -400))
    : { data: [] as { habit_id: string; joker_date: string }[] };
  const jokersOf = (id: string) => new Set((jokerRows ?? []).filter((j) => j.habit_id === id).map((j) => j.joker_date));

  return (
    <>
      <Card>
        <CardHeader title={t("habits.panelTitle")} />
        <CardBody className="space-y-3">
          {!habits.length ? <p className="text-sm text-fg-3">{t("habits.empty")}</p> : (
            <ul className="space-y-3" data-testid="coach-habits">
              {habits.map((h) => {
                const logs = logMaps.get(h.id) ?? new Map();
                const wp = weekProgress(h, logs, today);
                const rate = completionRate(h, logs, addDays(today, -29) < h.start_date ? h.start_date : addDays(today, -29), today);
                const hc = comments.filter((c) => c.habit_id === h.id).slice(0, 2);
                return (
                  <li key={h.id} className="space-y-2 rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{h.title}{h.kind === "count" && h.target_value !== null && <span className="font-normal text-fg-2"> · {formatNumber(h.target_value, locale, 2)} {h.unit ?? ""}</span>}</span>
                      <span className="flex items-center gap-2 text-xs text-fg-2">
                        {h.paused_at ? <Badge tone="warning">{t("habits.paused")}</Badge> : <>
                          <span>{t("habits.weekProgress", { done: wp.done, target: wp.target })}</span>
                          {rate !== null && <span>· {t("habits.rate", { rate })}</span>}
                          {h.streaks_enabled && <span>· {t("habits.streak", { count: streak(h, logs, today, jokersOf(h.id)) })}</span>}
                        </>}
                      </span>
                    </div>
                    <WeekDots habit={h} logs={logs} today={today} t={t} />
                    {hc.map((c) => <p key={c.id} className="text-xs text-fg-2">„{c.body}“ · {formatDate(c.created_at, locale)}</p>)}
                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-2">
                        <HabitCommentForm habitId={h.id} />
                        {(["pause", "archive"] as const).map((op) => {
                          const realOp = op === "pause" && h.paused_at ? "resume" : op;
                          return (
                            <form key={op} action={setHabitStateAction}>
                              <input type="hidden" name="id" value={h.id} /><input type="hidden" name="clientId" value={clientId} /><input type="hidden" name="op" value={realOp} />
                              <Button type="submit" variant="ghost" size="sm">{t(`habits.${realOp}`)}</Button>
                            </form>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit && <HabitForm clientId={clientId} today={today} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("activities.panelTitle")} description={t("activities.noCalories")} />
        <CardBody className="space-y-4">
          {planned.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-medium text-fg-2">{t("activities.planned")}</h3>
              <ul className="space-y-1 text-sm">
                {planned.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span>{formatDate(a.planned_date!, locale)} · {activityName(a, t)}
                      {a.target_duration_min !== null && ` · ${formatNumber(Number(a.target_duration_min), locale)} min`}
                      {a.target_distance_km !== null && ` · ${formatNumber(Number(a.target_distance_km), locale, 2)} km`}</span>
                    {canEdit && (
                      <form action={deleteActivityAction}>
                        <input type="hidden" name="id" value={a.id} /><input type="hidden" name="clientId" value={clientId} />
                        <Button type="submit" variant="ghost" size="sm">{t("activities.delete")}</Button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ActivityHistory rows={history} t={t} locale={locale} />
          {canEdit && <PlanActivityForm clientId={clientId} today={today} />}
        </CardBody>
      </Card>
    </>
  );
}
