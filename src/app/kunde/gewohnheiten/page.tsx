import { Link2, ListTodo } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { setHabitStateAction } from "@/server/daily-actions";
import { HabitForm } from "@/components/daily/daily-forms";
import { Button } from "@/components/ui/button";
import { loadHabits } from "@/server/daily";
import { addDays, isDueOn, jokerCandidate, JOKERS_PER_MONTH, streak, weekProgress } from "@/lib/habits";
import { JokerButton } from "@/components/s-training/joker-button";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { WeekDots } from "@/components/daily/week-dots";
import { HabitToday } from "./habit-toggle";
import { HabitPlanEditor } from "./habit-plan";
import { buildChains, nextInChain, type HabitPlan } from "@/lib/habit-chains";
import { cn } from "@/components/ui/cn";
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
  const { data: planRows } = active.length
    ? await supabase.from("habit_plans").select("habit_id, cue, after_habit_id").eq("client_id", clientId)
    : { data: [] as HabitPlan[] };
  const plans: HabitPlan[] = planRows ?? [];
  // Serien-Joker: eingesetzte Joker (für die Serie) und verbleibende im laufenden Monat
  const monthStart = `${today.slice(0, 7)}-01`;
  const { data: jokerRows } = active.some((h) => h.streaks_enabled)
    ? await supabase.from("streak_jokers").select("habit_id, joker_date").eq("client_id", clientId).gte("joker_date", addDays(monthStart, -400))
    : { data: [] as { habit_id: string; joker_date: string }[] };
  const jokersOf = (id: string) => new Set((jokerRows ?? []).filter((j) => j.habit_id === id).map((j) => j.joker_date));
  const jokersLeft = Math.max(0, JOKERS_PER_MONTH - (jokerRows ?? []).filter((j) => j.joker_date >= monthStart).length);
  const byId = new Map(active.map((h) => [h.id, h]));
  const doneToday = (id: string) => (logMaps.get(id)?.get(today) ?? 0) > 0;
  const dueToday = (id: string) => { const h = byId.get(id); return h ? isDueOn(h, today) : false; };
  const chains = buildChains(active.map((h) => h.id), plans);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("habits.title")} description={t(selfManaged ? "habits.subtitleSelf" : "habits.subtitle")} />
      {selfManaged && <div className="mb-4"><HabitForm clientId={clientId} today={today} /></div>}
      {!active.length ? <EmptyState icon={<ListTodo className="size-6" aria-hidden />} title={t(selfManaged ? "habits.selfEmpty" : "habits.clientEmpty")} /> : (
        <>
          <p className="mb-4 text-sm text-fg-3">{t("habits.encouragement")}</p>
          {active.length > 1 && (
            <Card className="mb-4 space-y-3 p-4" data-testid="habit-chains">
              <div>
                <h2 className="flex items-center gap-2 font-semibold"><Link2 className="size-4 text-gold" aria-hidden />{t("smart.habits.chainsTitle")}</h2>
                <p className="text-sm text-fg-2">{t("smart.habits.chainsLead")}</p>
              </div>
              {chains.length ? chains.map((chain) => {
                const next = nextInChain(chain.filter(dueToday), doneToday);
                return (
                  <ol key={chain[0]} className="flex flex-wrap items-center gap-2 text-sm" data-testid="habit-chain">
                    {chain.map((id, i) => (
                      <li key={id} className="flex items-center gap-2">
                        {i > 0 && <span className="text-fg-3" aria-hidden>→</span>}
                        <span className={cn("rounded-full border px-3 py-1",
                          !dueToday(id) ? "border-line text-fg-3" : doneToday(id) ? "border-gold bg-gold text-on-gold" : id === next ? "border-gold text-fg" : "border-line text-fg-2")}>
                          {byId.get(id)?.title}{!dueToday(id) && <> · {t("smart.habits.notToday")}</>}
                        </span>
                        {id === next && <span className="text-xs font-medium text-gold" data-testid="chain-next">{t("smart.habits.next")}</span>}
                      </li>
                    ))}
                    {!next && <li className="text-xs font-medium text-success" data-testid="chain-done">{t("smart.habits.chainDone")}</li>}
                  </ol>
                );
              }) : <p className="text-sm text-fg-3">{t("smart.habits.chainEmpty")}</p>}
            </Card>
          )}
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
                          {h.streaks_enabled && <> · {t("habits.streak", { count: streak(h, logs, today, jokersOf(h.id)) })}</>}
                        </p>
                        {h.streaks_enabled && (() => {
                          const miss = jokerCandidate(h, logs, today, jokersOf(h.id));
                          // Nur anbieten, wenn davor eine Serie bestand, die der Joker rettet
                          return miss && streak(h, logs, addDays(miss, -1), jokersOf(h.id)) > 0
                            ? <div className="mt-2"><JokerButton habitId={h.id} date={miss} left={miss >= monthStart ? jokersLeft : 0} /></div>
                            : null;
                        })()}
                      </div>
                      {due ? (
                        <HabitToday habitId={h.id} title={h.title} kind={h.kind} target={h.target_value} unit={h.unit} date={today} value={logs.get(today) ?? null} />
                      ) : <span className="text-xs text-fg-3">{t("habits.notDueToday")}</span>}
                    </div>
                    <WeekDots habit={h} logs={logs} today={today} t={t} />
                    <HabitPlanEditor habit={{ id: h.id, title: h.title }} plan={plans.find((p) => p.habit_id === h.id) ?? null}
                      others={active.filter((o) => o.id !== h.id).map((o) => ({ id: o.id, title: o.title }))} plans={plans} />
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
