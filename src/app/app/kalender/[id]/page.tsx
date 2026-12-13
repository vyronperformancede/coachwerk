import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Video } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime, formatMoney } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadAppointment, loadHosts, loadOrgTz } from "@/server/calendar";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { AppointmentEditForm, AppointmentStatusControls } from "@/components/calendar/calendar-forms";
import { utcToZonedInput } from "@/lib/calendar";
import { timeRange } from "@/components/calendar/appointment-card";
import { requestTime } from "@/lib/time";
import { intlTag } from "@/i18n/config";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("appointment");

export default async function AppointmentPage({ params }: PageProps<"/app/kalender/[id]">) {
  const { membership } = await requirePermission("calendar.manage");
  const { t, locale } = await getT();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await loadAppointment(id);
  if (!a) notFound();
  const [tz, hosts] = await Promise.all([loadOrgTz(membership.organizationId), loadHosts(membership.organizationId)]);
  const tag = intlTag(locale);
  const date = new Intl.DateTimeFormat(tag, { dateStyle: "full", timeZone: tz }).format(new Date(a.starts_at));
  const host = hosts.find((h) => h.id === a.host_user_id)?.name ?? "";
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/app/kalender" className="inline-flex min-h-11 items-center gap-2 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("calendar.detail.back")}</Link>
      <Card><CardBody className="space-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{a.title}</h1>
            <Badge tone={a.status === "scheduled" ? "gold" : a.status === "completed" ? "success" : "neutral"}>{t(`calendar.statuses.${a.status}`)}</Badge>
            <Badge>{t(`calendar.kinds.${a.kind}`)}</Badge>
          </div>
          {a.clients && <p className="mt-1 text-sm text-fg-2">{t("calendar.detail.with", { name: `${a.clients.first_name} ${a.clients.last_name}`.trim() })}{" · "}
            <Link href={`/app/kunden/${a.client_id}`} className="text-gold hover:underline">{t("clients.profile")}</Link></p>}
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-fg-3">{t("calendar.detail.when")}</dt><dd>{date}, {timeRange(a, locale, tz)} ({tz})</dd></div>
          <div><dt className="text-fg-3">{t("calendar.detail.host")}</dt><dd>{host}</dd></div>
          <div><dt className="text-fg-3">{t("calendar.detail.where")}</dt><dd>{t(`calendar.locations.${a.location}`)}{a.location_detail ? ` · ${a.location_detail}` : ""}</dd></div>
          {a.description && <div className="sm:col-span-2"><dt className="text-fg-3">{t("calendar.detail.note")}</dt><dd className="whitespace-pre-wrap">{a.description}</dd></div>}
          {a.status === "cancelled" && a.cancelled_at && (
            <div className="sm:col-span-2"><dt className="text-fg-3">{t("calendar.detail.cancelledInfo", { date: formatDateTime(a.cancelled_at, locale, tz) })}</dt>
              {a.cancel_reason && <dd>{t("calendar.detail.reasonLabel")}: {a.cancel_reason === "payment_timeout" ? t("bizTools.paidAppointments.timeoutReason") : a.cancel_reason}</dd>}</div>
          )}
          {a.payment_id && a.coaching_payments && (
            <div className="sm:col-span-2"><dt className="text-fg-3">{t("bizTools.paidAppointments.paymentLabel")}</dt>
              <dd className="flex flex-wrap items-center gap-2">
                {formatMoney(a.coaching_payments.amount_cents, locale, a.coaching_payments.currency)}
                <Badge tone={a.payment_hold_until ? "warning" : a.coaching_payments.status === "paid" ? "success" : "neutral"}>
                  {a.payment_hold_until ? t("bizTools.paidAppointments.pending") : t(`payments.statuses.${a.coaching_payments.status}`)}
                </Badge>
                <Link href={`/app/zahlungen/${a.payment_id}`} className="text-gold hover:underline">{t("bizTools.paidAppointments.openPayment")}</Link>
              </dd></div>
          )}
        </dl>
        <div className="flex flex-wrap gap-2 text-xs">
          {a.booked_by_client && <Badge tone="info">{t("calendar.detail.bookedByClient")}</Badge>}
          {a.series_id && <Badge>{t("calendar.detail.series")}</Badge>}
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          {a.meeting_url && a.status === "scheduled" && (
            <a href={a.meeting_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-gold hover:underline"><Video className="size-4" aria-hidden />{t("calendar.detail.join")}</a>
          )}
          <a href={`/api/calendar/ics?id=${a.id}`} className="inline-flex items-center gap-1.5 text-gold hover:underline"><Download className="size-4" aria-hidden />{t("calendar.detail.ics")}</a>
        </div>
        {a.status === "scheduled" && (
          <AppointmentEditForm appt={{
            id: a.id, title: a.title, kind: a.kind, start: utcToZonedInput(new Date(a.starts_at), tz),
            duration: Math.max(5, Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000)),
            location: a.location, locationDetail: a.location_detail ?? "", meetingUrl: a.meeting_url ?? "", description: a.description ?? "", hasClient: Boolean(a.client_id),
          }} />
        )}
        <AppointmentStatusControls id={a.id} status={a.status} inSeries={Boolean(a.series_id)} isPast={new Date(a.starts_at).getTime() < requestTime()} />
      </CardBody></Card>
    </div>
  );
}
