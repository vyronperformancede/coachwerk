import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requestTime } from "@/lib/time";
import { isoDateInTz } from "@/lib/training-schedule";
import { nextDueDate } from "@/lib/checkins/questions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { toggleScheduleAction } from "@/app/app/check-ins/actions";
import { CheckinStatusBadge } from "./status-badge";
import { RequestCheckinForm, ScheduleForm } from "./client-checkin-forms";

/** Check-in-Bereich auf der Kunden-Detailseite (nur mit checkins.manage). */
export async function ClientCheckinPanel({ clientId }: { clientId: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date(requestTime()));
  await supabase.rpc("sync_due_checkins", { p_client: clientId });
  const [{ data: schedules }, { data: templates }, { data: recent }] = await Promise.all([
    supabase.from("checkin_schedules").select("id, interval_days, start_date, active, checkin_templates(name)").eq("client_id", clientId).order("created_at"),
    supabase.from("checkin_templates").select("id, name").is("archived_at", null).order("name"),
    supabase.from("checkins").select("id, title, due_date, status").eq("client_id", clientId).order("due_date", { ascending: false }).limit(6),
  ]);

  return (
    <Card>
      <CardHeader title={t("checkins.schedule.title")} action={<Link href="/app/check-ins" className="text-sm text-gold hover:text-gold-light">{t("checkins.schedule.allCheckins")}</Link>} />
      <CardBody className="space-y-4">
        {!schedules?.length ? <p className="text-sm text-fg-3">{t("checkins.schedule.empty")}</p> : (
          <ul className="space-y-2" data-testid="checkin-schedules">
            {schedules.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{(s.checkin_templates as { name: string } | null)?.name}</span>
                  <span className="text-fg-2"> · {s.interval_days === 7 ? t("checkins.schedule.weekly") : t("checkins.schedule.everyDays", { days: s.interval_days })}</span>
                  {s.active
                    ? <span className="text-fg-3"> · {t("checkins.schedule.next", { date: formatDate(nextDueDate(s.start_date, s.interval_days, today), locale) })}</span>
                    : <Badge className="ml-2" tone="warning">{t("checkins.schedule.paused")}</Badge>}
                </span>
                <form action={toggleScheduleAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="clientId" value={clientId} />
                  <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                  <Button type="submit" variant="ghost" size="sm">{s.active ? t("checkins.schedule.pause") : t("checkins.schedule.resume")}</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {!templates?.length ? (
          <p className="text-sm text-fg-3"><Link href="/app/check-ins?tab=templates" className="text-gold hover:text-gold-light">{t("checkins.schedule.noTemplates")}</Link></p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <ScheduleForm clientId={clientId} templates={templates} defaultDate={today} />
            <RequestCheckinForm clientId={clientId} templates={templates} />
          </div>
        )}
        {!!recent?.length && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-fg-2">{t("checkins.schedule.recent")}</h3>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/app/check-ins/${c.id}`} className="flex min-h-11 items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-surface-2">
                    <span className="truncate">{c.title} · {formatDate(c.due_date, locale)}</span>
                    <CheckinStatusBadge status={c.status} dueDate={c.due_date} today={today} t={t} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
