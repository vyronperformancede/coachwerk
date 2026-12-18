import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { CalendarFeedCard } from "@/components/coach-tools/calendar-feed-card";
import { pageMetadata } from "@/lib/page-meta";
import { ScheduleForm } from "./schedule-form";

export const generateMetadata = () => pageMetadata("trainingTimes");

/** Feste Trainingszeiten → erscheinen über das Kalender-Abo im eigenen Kalender. */
export default async function TrainingTimesPage() {
  const { clientId, user } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const [{ data: schedule }, { data: feed }, { plan }] = await Promise.all([
    supabase.from("training_schedules").select("weekdays, start_time, minutes, in_feed").eq("client_id", clientId).maybeSingle(),
    supabase.from("calendar_feeds").select("created_at").eq("user_id", user.id).maybeSingle(),
    loadTodayPlan(clientId, today),
  ]);
  const planDays = (plan?.days ?? []).filter((d) => !d.is_rest && d.exercises.length > 0).map((d) => d.day_index).sort();
  const dayNames = (days: number[]) => days.map((d) => t(`training.weekdaysShort.${d}` as MessageKey)).join(", ");
  const initial = schedule
    ? { weekdays: schedule.weekdays, time: schedule.start_time.slice(0, 5), minutes: schedule.minutes, inFeed: schedule.in_feed }
    : { weekdays: planDays.length ? planDays : [0, 2, 4], time: "18:00", minutes: 60, inFeed: true };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("sTraining.schedule.pageTitle")} description={t("sTraining.schedule.lead")}
        actions={<Link href="/kunde/training" className="text-sm text-gold hover:underline">{t("sTraining.offline.back")}</Link>} />
      <Card>
        <CardHeader title={t("sTraining.schedule.open")}
          description={schedule
            ? t("sTraining.schedule.current", { days: dayNames(schedule.weekdays), time: schedule.start_time.slice(0, 5), minutes: schedule.minutes })
            : planDays.length ? t("sTraining.schedule.prefill", { days: dayNames(planDays) }) : t("sTraining.schedule.none")} />
        <CardBody>
          <ScheduleForm initial={initial} exists={!!schedule} />
          <p className="mt-3 text-xs text-fg-3">{t("sTraining.schedule.privacy")}</p>
        </CardBody>
      </Card>
      {!feed && <p className="text-sm text-fg-2">{t("sTraining.schedule.feedHint")}</p>}
      <CalendarFeedCard activeSince={feed?.created_at ?? null} />
    </div>
  );
}
