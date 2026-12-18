import { CalendarPlus, Download, Video } from "lucide-react";
import { CalendarFeedCard } from "@/components/coach-tools/calendar-feed-card";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadAppointmentsBetween, loadAppointmentTypes, loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ClientAppointmentActions, PendingPaymentActions } from "@/components/calendar/booking";
import { formatMoney } from "@/i18n/format";
import { timeRange } from "@/components/calendar/appointment-card";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { intlTag } from "@/i18n/config";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("calendar");

export default async function ClientCalendarPage({ searchParams }: PageProps<"/kunde/kalender">) {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const now = requestTime();
  const tz = await loadOrgTz(membership.organizationId);
  const [upcoming, past, types] = await Promise.all([
    loadAppointmentsBetween(new Date(now - 3600_000).toISOString(), new Date(now + 400 * 86400_000).toISOString(), { clientId }),
    loadAppointmentsBetween(new Date(now - 180 * 86400_000).toISOString(), new Date(now).toISOString(), { clientId, includeCancelled: true }),
    loadAppointmentTypes(),
  ]);
  const notice = new Map(types.map((x) => [x.id, x.cancel_notice_hours]));
  const tag = intlTag(locale);
  const date = (iso: string) => new Intl.DateTimeFormat(tag, { weekday: "long", day: "2-digit", month: "long", timeZone: tz }).format(new Date(iso));
  const today = dayInTz(new Date(now), tz);
  const cancelledUpcoming = (await loadAppointmentsBetween(new Date(now).toISOString(), new Date(now + 400 * 86400_000).toISOString(), { clientId, includeCancelled: true }))
    .filter((a) => a.status === "cancelled");
  const history = [...past.filter((a) => a.status !== "scheduled" || new Date(a.ends_at).getTime() < now), ...cancelledUpcoming]
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 30);

  const { data: feed } = await (await createClient()).from("calendar_feeds").select("created_at").maybeSingle();
  return (
    <>
      <PageHeader title={t("calendar.title")} description={t("calendar.clientSubtitle")}
        actions={<ButtonLink href="/kunde/kalender/buchen"><CalendarPlus className="size-4" aria-hidden />{t("calendar.book.button")}</ButtonLink>} />
      {sp.gebucht === "1" && <Alert tone="success" className="mb-4">{t("calendar.book.booked")}</Alert>}
      {sp.bezahlt === "1" && <Alert tone="success" className="mb-4">{t("bizTools.paidAppointments.paidReturn")}</Alert>}
      {sp.zahlung === "abgebrochen" && <Alert tone="warning" className="mb-4">{t("bizTools.paidAppointments.cancelledReturn")}</Alert>}
      <Card className="mb-6">
        <CardHeader title={t("calendar.upcoming")} action={upcoming.length ? <a href="/api/calendar/ics" className="inline-flex items-center gap-1 text-sm text-gold hover:underline"><Download className="size-3.5" aria-hidden />.ics</a> : undefined} />
        {upcoming.filter((a) => a.status === "scheduled").length === 0 ? <EmptyState title={t("calendar.noUpcoming")} /> : (
          <ul className="divide-y divide-line">
            {upcoming.filter((a) => a.status === "scheduled").map((a) => {
              const hours = a.type_id ? notice.get(a.type_id) ?? 24 : 24;
              const canChange = new Date(a.starts_at).getTime() - now > hours * 3600_000;
              return (
                <li key={a.id} className="space-y-2 px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm text-fg-2">{date(a.starts_at)} · <span className="tabular-nums">{timeRange(a, locale, tz)}</span></p>
                      <p className="font-medium">{a.title}</p>
                      <p className="text-xs text-fg-3">{t(`calendar.locations.${a.location}`)}{a.location_detail ? ` · ${a.location_detail}` : ""}</p>
                      {a.description && <p className="mt-1 whitespace-pre-wrap text-sm text-fg-2">{a.description}</p>}
                      {a.coaching_payments && (
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-2">
                          {formatMoney(a.coaching_payments.amount_cents, locale, a.coaching_payments.currency)}
                          <Badge tone={a.payment_hold_until ? "warning" : a.coaching_payments.status === "paid" ? "success" : "neutral"}>
                            {a.payment_hold_until ? t("bizTools.paidAppointments.pending") : t(`payments.statuses.${a.coaching_payments.status}`)}
                          </Badge>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm">
                      {a.meeting_url && <a href={a.meeting_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold hover:underline"><Video className="size-4" aria-hidden />{t("calendar.detail.join")}</a>}
                      <a href={`/api/calendar/ics?id=${a.id}`} className="text-gold hover:underline">{t("calendar.detail.ics")}</a>
                    </div>
                  </div>
                  {a.payment_hold_until
                    ? <PendingPaymentActions id={a.id} holdUntil={a.payment_hold_until} tz={tz} />
                    : <ClientAppointmentActions id={a.id} typeId={a.type_id} hostId={a.host_user_id} tz={tz} today={today} canChange={canChange} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {history.length > 0 && (
        <Card>
          <CardHeader title={t("calendar.past")} />
          <CardBody>
            <ul className="space-y-2 text-sm">
              {history.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-fg-2">{date(a.starts_at)}, {timeRange(a, locale, tz)}</span>
                  <span>{a.title}</span>
                  <Badge tone={a.status === "completed" ? "success" : "neutral"}>{t(`calendar.statuses.${a.status}`)}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      <p className="mt-3 text-xs text-fg-3">{t("calendar.timezoneNote", { tz })}</p>
      <div className="mt-6 max-w-2xl"><CalendarFeedCard activeSince={feed?.created_at ?? null} /></div>
    </>
  );
}
