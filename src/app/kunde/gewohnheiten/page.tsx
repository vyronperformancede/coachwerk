import { ListTodo } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { setHabitStateAction } from "@/server/daily-actions";
import { HabitForm } from "@/components/daily/daily-forms";
import { Button } from "@/components/ui/button";
import { loadHabits } from "@/server/daily";
import { isDueOn, streak, weekProgress } from "@/lib/habits";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { WeekDots } from "@/components/daily/week-dots";
import { HabitToday } from "./habit-toggle";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("habits");

export default async function HabitsPage() {
  const { clientId, membership } = await requireClient();
  // Im persönlichen Bereich (ohne Coach) legt der Nutzer seine Gewohnheiten selbst an
  const selfManaged = membership.kind === "personal";
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date(requestTime()));
  const { habits, logMaps, comments } = await loadHabits(supabase, clientId, today, { includePaused: false });
  const active = habits.filter((h) => !h.end_date || h.end_date >= today);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("habits.title")} description={t(selfManaged ? "habits.subtitleSelf" : "habits.subtitle")} />
      {selfManaged && <div className="mb-4"><HabitForm clientId={clientId} today={today} /></div>}
      {!active.length ? <EmptyState icon={<ListTodo className="size-6" aria-hidden />} title={t(selfManaged ? "habits.selfEmpty" : "habits.clientEmpty")} /> : (
        <>
          <p className="mb-4 text-sm text-fg-3">{t("habits.encouragement")}</p>
          <ul className="space-y-3" data-testid="client-habits">
            {active.map((h) => {
              const logs = logMaps.get(h.id) ?? new Map<string, number>();
              const wp = weekProgress(h, logs, today);
              const due = isDueOn(h, today);
              const hc = comments.filter((c) => c.habit_id === h.id).slice(0, 2);
              return (
                <li key={h.id}>
                  <Card className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="font-medium">{h.title}</p>
                        {h.description && <p className="text-sm text-fg-2">{h.description}</p>}
                        <p className="mt-1 text-xs text-fg-3">
                          {h.kind === "count" && h.target_value !== null && <>{t("habits.target")}: {formatNumber(h.target_value, locale, 2)} {h.unit ?? ""} · </>}
                          {t("habits.thisWeek")}: {t("habits.weekProgress", { done: wp.done, target: wp.target })}
                          {h.streaks_enabled && <> · {t("habits.streak", { count: streak(h, logs, today) })}</>}
                        </p>
                      </div>
                      {due ? (
                        <HabitToday habitId={h.id} title={h.title} kind={h.kind} target={h.target_value} unit={h.unit} date={today} value={logs.get(today) ?? null} />
                      ) : <span className="text-xs text-fg-3">{t("habits.notDueToday")}</span>}
                    </div>
                    <WeekDots habit={h} logs={logs} today={today} t={t} />
                    {selfManaged && (
                      <form action={setHabitStateAction} className="flex justify-end">
                        <input type="hidden" name="id" value={h.id} />
                        <input type="hidden" name="clientId" value={clientId} />
                        <input type="hidden" name="op" value="archive" />
                        <Button type="submit" variant="ghost" size="sm">{t("habits.archive")}</Button>
                      </form>
                    )}
                    {hc.length > 0 && (
                      <div className="rounded-lg bg-surface-2 p-2 text-sm">
                        <p className="text-xs text-fg-3">{t("habits.comments")}</p>
                        {hc.map((c) => <p key={c.id}>„{c.body}“ <span className="text-xs text-fg-3">· {formatDate(c.created_at, locale)}</span></p>)}
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
